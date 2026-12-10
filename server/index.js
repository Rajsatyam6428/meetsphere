import express from 'express';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import cors from 'cors';
import { Server } from 'socket.io';
import {
  listStore,
  getMeetingByCode,
  createMeeting,
  updateMeeting,
  deleteMeeting,
  upsertHistoryRecord,
  deleteHistoryRecord,
  generateMeetingCode,
  generateMeetingPassword,
  getTunnelConfig,
  saveTunnelConfig,
} from './store.js';
import {
  answerAssistantQuestion,
  extractAutoNote,
  generateSummaryWithOptionalGemini,
  translateText,
} from './summarizer.js';
import { registerAuthRoutes } from './auth.js';
import { getTunnelStatus, startTunnel, stopTunnel } from './tunnel.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.set('trust proxy', 1);
app.use(cors());
app.use(express.json({ limit: '4mb' }));

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

// Live in-memory meeting room state
const liveRooms = new Map();

function normalizeCode(code) {
  return String(code || '').trim().toLowerCase();
}

function getOrCreateLiveRoom(rawCode, passwordHint = '') {
  const code = normalizeCode(rawCode);
  if (!liveRooms.has(code)) {
    const scheduled = getMeetingByCode(code);
    liveRooms.set(code, {
      code,
      title: scheduled?.title || `Meeting (${code})`,
      password: scheduled?.password || String(passwordHint || '').trim() || generateMeetingPassword(),
      hostSocketId: null,
      hostUserId: null,
      locked: false,
      waitingRoomEnabled: Boolean(scheduled?.waitingRoomEnabled),
      permissions: {
        allowScreenShare: true,
        allowChat: true,
        allowMic: true,
        allowVideo: true,
        allowWhiteboard: true,
      },
      participants: new Map(),
      waitingRoom: new Map(),
      chatMessages: [],
      transcript: [],
      autoNotes: [],
      actionItems: [],
      attendance: [],
      polls: [],
      moods: new Map(),
      topics: [],
      tempChatSeconds: 0,
      interpreterSocketId: null,
      gameState: null,
      whiteboardStrokes: [],
      breakoutRooms: {
        active: false,
        rooms: [],
        endsAt: null,
      },
      recording: {
        active: false,
        startedBy: null,
        startedAt: null,
      },
      startedAt: Date.now(),
    });
  }
  return liveRooms.get(code);
}

function serializeParticipants(room) {
  return Array.from(room.participants.values());
}

function serializeWaitingRoom(room) {
  return Array.from(room.waitingRoom.values());
}

function emitRoomStateToHost(room) {
  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit('waiting-room-updated', serializeWaitingRoom(room));
  }
}

function isActiveHostSocket(room) {
  return Boolean(room.hostSocketId && room.participants.has(room.hostSocketId));
}

function admitSocketToRoom(socket, room, userInfo) {
  const activeHostPresent = isActiveHostSocket(room);
  const isFirst = room.participants.size === 0;
  const isHost =
    isFirst || (!activeHostPresent && Boolean(room.hostUserId && room.hostUserId === userInfo.userId));
  if (isHost) {
    room.hostSocketId = socket.id;
    room.hostUserId = userInfo.userId;
  }

  const micLocked = !isHost && !room.permissions.allowMic;
  const participant = {
    socketId: socket.id,
    userId: userInfo.userId,
    name: userInfo.name,
    avatarColor: userInfo.avatarColor || '#1A73E8',
    isHost,
    muted: micLocked ? true : Boolean(userInfo.muted),
    micLocked,
    videoOff: Boolean(userInfo.videoOff),
    handRaised: false,
    screenSharing: false,
    activeSpeaker: false,
    breakoutRoomId: null,
    joinedAt: Date.now(),
  };

  room.participants.set(socket.id, participant);
  socket.join(`room:${room.code}`);
  socket.data.roomCode = room.code;
  socket.data.userId = userInfo.userId;

  // Smart Attendance tracking
  const nowIso = new Date().toISOString();
  const existingAtt = room.attendance.find((a) => a.userId === userInfo.userId);
  if (existingAtt) {
    existingAtt.name = userInfo.name;
    existingAtt.status = 'active';
    existingAtt.lastJoinedAt = Date.now();
    existingAtt.rejoinCount = (existingAtt.rejoinCount || 0) + 1;
  } else {
    room.attendance.push({
      userId: userInfo.userId,
      name: userInfo.name,
      avatarColor: userInfo.avatarColor || '#1A73E8',
      role: isHost ? 'Host' : 'Participant',
      firstJoinedAt: nowIso,
      lastJoinedAt: Date.now(),
      leftAt: null,
      durationSeconds: 0,
      rejoinCount: 0,
      status: 'active',
    });
  }

  // Existing peers in the main room (breakoutRoomId === null)
  const peers = serializeParticipants(room).filter((p) => p.socketId !== socket.id);

  socket.emit('room-joined', {
    code: room.code,
    title: room.title,
    password: room.password,
    self: participant,
    peers,
    waitingRoom: isHost ? serializeWaitingRoom(room) : [],
    hostSocketId: room.hostSocketId,
    locked: room.locked,
    waitingRoomEnabled: room.waitingRoomEnabled,
    permissions: room.permissions,
    chatMessages: room.chatMessages,
    transcript: room.transcript,
    autoNotes: room.autoNotes,
    actionItems: room.actionItems,
    attendance: room.attendance,
    polls: room.polls,
    moodSummary: Array.from(room.moods.values()),
    topics: room.topics,
    tempChatSeconds: room.tempChatSeconds,
    interpreterSocketId: room.interpreterSocketId,
    gameState: room.gameState,
    whiteboardStrokes: room.whiteboardStrokes,
    breakoutRooms: room.breakoutRooms,
    recording: room.recording,
    startedAt: room.startedAt,
  });

  socket.to(`room:${room.code}`).emit('peer-joined', participant);
  io.to(`room:${room.code}`).emit('attendance-updated', room.attendance);
}

io.on('connection', (socket) => {
  socket.on('check-room', ({ code: rawCode }, callback) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    const scheduled = getMeetingByCode(code);
    const response = {
      code,
      title: room?.title || scheduled?.title || `MeetSphere (${code})`,
      participantCount: room ? room.participants.size : 0,
      locked: room ? room.locked : false,
      requiresPassword: Boolean(room ? room.password : scheduled?.password || true),
      waitingRoomEnabled: room ? room.waitingRoomEnabled : Boolean(scheduled?.waitingRoomEnabled),
      participantsPreview: room
        ? serializeParticipants(room)
            .slice(0, 4)
            .map((p) => ({ name: p.name, avatarColor: p.avatarColor }))
        : [],
    };
    if (typeof callback === 'function') callback(response);
  });

  socket.on('join-room', ({ code: rawCode, user, password: suppliedPassword }) => {
    const code = normalizeCode(rawCode);
    if (!code || !user?.name) return;
    const room = getOrCreateLiveRoom(code, suppliedPassword);

    // If user is already in participants (rejoin), remove stale entry
    if (room.participants.has(socket.id)) {
      room.participants.delete(socket.id);
    }

    const activeHostPresent = isActiveHostSocket(room);
    const willBeHost =
      room.participants.size === 0 ||
      (!activeHostPresent && Boolean(room.hostUserId && room.hostUserId === user.userId));

    if (room.locked && !willBeHost) {
      socket.emit('join-rejected', {
        reason: 'This meeting has been locked by the host.',
      });
      return;
    }

    if (room.password && !willBeHost) {
      const attempt = String(suppliedPassword || '').trim();
      if (!attempt) {
        socket.emit('join-rejected', {
          reason: 'Please enter the meeting password to join this room.',
          code: 'PASSWORD_REQUIRED',
        });
        return;
      }
      if (attempt !== room.password) {
        socket.emit('join-rejected', {
          reason: 'Incorrect meeting password. Check the passcode shared by the host.',
          code: 'INVALID_PASSWORD',
        });
        return;
      }
    }

    if (room.waitingRoomEnabled && !willBeHost) {
      const guest = {
        socketId: socket.id,
        userId: user.userId,
        name: user.name,
        avatarColor: user.avatarColor || '#1A73E8',
        muted: Boolean(user.muted),
        videoOff: Boolean(user.videoOff),
        requestedAt: Date.now(),
      };
      room.waitingRoom.set(socket.id, guest);
      socket.data.waitingRoomCode = code;
      socket.emit('waiting-for-host', {
        code,
        title: room.title,
      });
      emitRoomStateToHost(room);
      return;
    }

    admitSocketToRoom(socket, room, user);
  });

  socket.on('admit-waiting', ({ code: rawCode, targetSocketId }) => {
    const room = liveRooms.get(normalizeCode(rawCode));
    if (!room || room.hostSocketId !== socket.id) return;

    const targets =
      targetSocketId === 'all'
        ? Array.from(room.waitingRoom.values())
        : [room.waitingRoom.get(targetSocketId)].filter(Boolean);

    for (const guest of targets) {
      room.waitingRoom.delete(guest.socketId);
      const guestSocket = io.sockets.sockets.get(guest.socketId);
      if (guestSocket) {
        guestSocket.data.waitingRoomCode = null;
        admitSocketToRoom(guestSocket, room, guest);
      }
    }
    emitRoomStateToHost(room);
  });

  socket.on('deny-waiting', ({ code: rawCode, targetSocketId }) => {
    const room = liveRooms.get(normalizeCode(rawCode));
    if (!room || room.hostSocketId !== socket.id) return;
    const guest = room.waitingRoom.get(targetSocketId);
    if (!guest) return;
    room.waitingRoom.delete(targetSocketId);
    const guestSocket = io.sockets.sockets.get(targetSocketId);
    if (guestSocket) {
      guestSocket.data.waitingRoomCode = null;
      guestSocket.emit('join-rejected', {
        reason: 'The host declined your request to join this meeting.',
      });
    }
    emitRoomStateToHost(room);
  });

  // WebRTC Peer-to-Peer Signaling
  socket.on('webrtc-offer', ({ targetSocketId, offer }) => {
    io.to(targetSocketId).emit('webrtc-offer', {
      fromSocketId: socket.id,
      offer,
    });
  });

  socket.on('webrtc-answer', ({ targetSocketId, answer }) => {
    io.to(targetSocketId).emit('webrtc-answer', {
      fromSocketId: socket.id,
      answer,
    });
  });

  socket.on('webrtc-ice-candidate', ({ targetSocketId, candidate }) => {
    io.to(targetSocketId).emit('webrtc-ice-candidate', {
      fromSocketId: socket.id,
      candidate,
    });
  });

  // Media state updates (mute, cam, hand raise, screen share, active speaker)
  socket.on('media-state-changed', ({ code: rawCode, patch }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const participant = room.participants.get(socket.id);
    if (!participant) return;

    const sanitizedPatch = { ...(patch || {}) };
    if (
      'muted' in sanitizedPatch &&
      sanitizedPatch.muted === false &&
      !participant.isHost &&
      participant.micLocked
    ) {
      participant.muted = true;
      sanitizedPatch.muted = true;
      socket.emit('force-muted', { locked: true, reason: 'host-locked' });
    }

    const allowedKeys = ['muted', 'videoOff', 'handRaised', 'screenSharing', 'activeSpeaker'];
    for (const key of allowedKeys) {
      if (key in sanitizedPatch) {
        participant[key] = Boolean(sanitizedPatch[key]);
      }
    }
    io.to(`room:${code}`).emit('peer-updated', {
      socketId: socket.id,
      patch: sanitizedPatch,
    });
  });

  // Reactions
  socket.on('send-reaction', ({ code: rawCode, emoji }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const participant = room.participants.get(socket.id);
    if (!participant) return;
    io.to(`room:${code}`).emit('reaction-received', {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      socketId: socket.id,
      senderName: participant.name,
      emoji,
    });
  });

  // Group Chat (supports main room, breakout scoping, and Temporary Chat auto-delete)
  socket.on('send-chat', ({ code: rawCode, text }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || !text?.trim()) return;
    const participant = room.participants.get(socket.id);
    if (!participant) return;
    if (!room.permissions.allowChat && !participant.isHost) return;

    const nowMs = Date.now();
    const msg = {
      id: `msg-${nowMs}-${Math.random().toString(36).slice(2, 6)}`,
      senderSocketId: socket.id,
      senderUserId: participant.userId,
      senderName: participant.name,
      avatarColor: participant.avatarColor,
      text: text.trim().slice(0, 2000),
      breakoutRoomId: participant.breakoutRoomId || null,
      expiresAt: room.tempChatSeconds > 0 ? nowMs + room.tempChatSeconds * 1000 : null,
      timestamp: new Date(nowMs).toISOString(),
    };
    room.chatMessages.push(msg);
    if (room.chatMessages.length > 300) {
      room.chatMessages = room.chatMessages.slice(-300);
    }
    io.to(`room:${code}`).emit('chat-received', msg);

    const autoNote = extractAutoNote(msg.text, participant.name);
    if (autoNote) {
      room.autoNotes.push(autoNote);
      io.to(`room:${code}`).emit('notes-updated', room.autoNotes);
    }
  });

  // Live Transcription / Captions + Automatic Notes extraction
  socket.on('send-transcript', ({ code: rawCode, text, isFinal }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || !text?.trim()) return;
    const participant = room.participants.get(socket.id);
    if (!participant) return;

    const entry = {
      id: `tr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      socketId: socket.id,
      speakerName: participant.name,
      text: text.trim(),
      isFinal: Boolean(isFinal),
      breakoutRoomId: participant.breakoutRoomId || null,
      timestamp: new Date().toISOString(),
    };

    if (entry.isFinal) {
      room.transcript.push(entry);
      if (room.transcript.length > 500) {
        room.transcript = room.transcript.slice(-500);
      }
      const autoNote = extractAutoNote(entry.text, participant.name);
      if (autoNote) {
        room.autoNotes.push(autoNote);
        io.to(`room:${code}`).emit('notes-updated', room.autoNotes);
      }
    }
    io.to(`room:${code}`).emit('transcript-received', entry);
  });

  // Virtual Handshakes
  socket.on('send-handshake', ({ code: rawCode, targetSocketId }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const sender = room.participants.get(socket.id);
    if (!sender) return;
    const target = targetSocketId ? room.participants.get(targetSocketId) : null;
    io.to(`room:${code}`).emit('handshake-received', {
      id: `hs-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      fromSocketId: socket.id,
      fromName: sender.name,
      toSocketId: target?.socketId || null,
      toName: target?.name || 'everyone',
    });
  });

  // Live Polls & Quizzes
  socket.on('poll-create', ({ code: rawCode, question, kind, options }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || !question?.trim() || !Array.isArray(options)) return;
    const sender = room.participants.get(socket.id);
    if (!sender) return;
    const poll = {
      id: `poll-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      question: question.trim(),
      kind: kind === 'quiz' ? 'quiz' : 'poll',
      options: options
        .filter((o) => o?.text?.trim())
        .map((o, idx) => ({
          id: `opt-${idx}-${Date.now()}`,
          text: o.text.trim(),
          isCorrect: Boolean(o.isCorrect),
          votes: [],
        })),
      closed: false,
      createdBy: sender.name,
      createdAt: new Date().toISOString(),
    };
    if (poll.options.length < 2) return;
    room.polls.unshift(poll);
    io.to(`room:${code}`).emit('polls-updated', room.polls);
  });

  socket.on('poll-vote', ({ code: rawCode, pollId, optionId }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const sender = room.participants.get(socket.id);
    if (!sender) return;
    const poll = room.polls.find((p) => p.id === pollId);
    if (!poll || poll.closed) return;
    for (const opt of poll.options) {
      opt.votes = opt.votes.filter((uid) => uid !== sender.userId);
      if (opt.id === optionId) {
        opt.votes.push(sender.userId);
      }
    }
    io.to(`room:${code}`).emit('polls-updated', room.polls);
  });

  socket.on('poll-close', ({ code: rawCode, pollId }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const poll = room.polls.find((p) => p.id === pollId);
    if (!poll) return;
    poll.closed = true;
    io.to(`room:${code}`).emit('polls-updated', room.polls);
  });

  // Consent-based Live Mood Detection
  socket.on('mood-update', ({ code: rawCode, consented, mood, engagement }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const sender = room.participants.get(socket.id);
    if (!sender) return;
    if (!consented) {
      room.moods.delete(socket.id);
    } else {
      room.moods.set(socket.id, {
        socketId: socket.id,
        name: sender.name,
        mood: mood || 'Focused',
        engagement: Math.max(0, Math.min(100, Number(engagement) || 75)),
      });
    }
    io.to(`room:${code}`).emit('mood-updated', Array.from(room.moods.values()));
  });

  // Automatic & Manual Notes
  socket.on('note-add', ({ code: rawCode, text }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || !text?.trim()) return;
    const sender = room.participants.get(socket.id);
    if (!sender) return;
    room.autoNotes.push({
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      speakerName: sender.name,
      text: text.trim(),
      pinned: true,
      timestamp: new Date().toISOString(),
    });
    io.to(`room:${code}`).emit('notes-updated', room.autoNotes);
  });

  // One-Click Action Items
  socket.on('action-item-add', ({ code: rawCode, task, assignee, deadline }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || !task?.trim()) return;
    room.actionItems.push({
      id: `act-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      task: task.trim(),
      assignee: (assignee || 'Unassigned').trim(),
      deadline: deadline || '',
      completed: false,
      createdAt: new Date().toISOString(),
    });
    io.to(`room:${code}`).emit('action-items-updated', room.actionItems);
  });

  socket.on('action-item-toggle', ({ code: rawCode, itemId }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const item = room.actionItems.find((a) => a.id === itemId);
    if (!item) return;
    item.completed = !item.completed;
    io.to(`room:${code}`).emit('action-items-updated', room.actionItems);
  });

  // Meeting Topic Time Tracker
  socket.on('topic-add', ({ code: rawCode, title: topicTitle }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || !topicTitle?.trim()) return;
    room.topics.push({
      id: `top-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: topicTitle.trim(),
      elapsedSeconds: 0,
      activeSince: null,
    });
    io.to(`room:${code}`).emit('topics-updated', room.topics);
  });

  socket.on('topic-toggle', ({ code: rawCode, topicId }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const now = Date.now();
    for (const t of room.topics) {
      if (t.activeSince) {
        t.elapsedSeconds += Math.max(0, Math.floor((now - t.activeSince) / 1000));
        t.activeSince = null;
      } else if (t.id === topicId) {
        t.activeSince = now;
      }
    }
    io.to(`room:${code}`).emit('topics-updated', room.topics);
  });

  // Sign Language Interpreter Designation
  socket.on('interpreter-set', ({ code: rawCode, targetSocketId }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    room.interpreterSocketId = targetSocketId || null;
    io.to(`room:${code}`).emit('interpreter-updated', room.interpreterSocketId);
  });

  // Multiplayer Break Games (Tic-Tac-Toe & Trivia)
  socket.on('game-action', ({ code: rawCode, action }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const sender = room.participants.get(socket.id);
    if (!sender) return;

    const checkTttWinner = (b) => {
      const lines = [
        [0, 1, 2], [3, 4, 5], [6, 7, 8],
        [0, 3, 6], [1, 4, 7], [2, 5, 8],
        [0, 4, 8], [2, 4, 6],
      ];
      for (const [a, c, d] of lines) {
        if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
      }
      return b.every(Boolean) ? 'DRAW' : null;
    };

    if (action?.type === 'start-tictactoe') {
      room.gameState = {
        type: 'tictactoe',
        board: Array(9).fill(null),
        turn: 'X',
        playerX: sender.name,
        playerO: null,
        winner: null,
      };
    } else if (action?.type === 'move-tictactoe' && room.gameState?.type === 'tictactoe') {
      const g = room.gameState;
      const idx = Number(action.index);
      if (g.winner || idx < 0 || idx > 8 || g.board[idx]) return;
      if (g.turn === 'O' && !g.playerO && sender.name !== g.playerX) {
        g.playerO = sender.name;
      }
      g.board[idx] = g.turn;
      g.winner = checkTttWinner(g.board);
      if (!g.winner) g.turn = g.turn === 'X' ? 'O' : 'X';
    } else if (action?.type === 'start-trivia') {
      room.gameState = {
        type: 'trivia',
        questionIndex: 0,
        scores: {},
        answeredBy: {},
      };
    } else if (action?.type === 'answer-trivia' && room.gameState?.type === 'trivia') {
      const g = room.gameState;
      const qKey = String(g.questionIndex);
      if (!g.answeredBy[qKey]) g.answeredBy[qKey] = {};
      if (!(sender.userId in g.answeredBy[qKey])) {
        g.answeredBy[qKey][sender.userId] = action.choiceIndex;
        if (action.isCorrect) {
          g.scores[sender.name] = (g.scores[sender.name] || 0) + 1;
        }
      }
    } else if (action?.type === 'next-trivia' && room.gameState?.type === 'trivia') {
      room.gameState.questionIndex = (room.gameState.questionIndex + 1) % 6;
    } else if (action?.type === 'close-game') {
      room.gameState = null;
    }

    io.to(`room:${code}`).emit('game-updated', room.gameState);
  });

  // Interactive Collaborative Whiteboard
  socket.on('whiteboard-action', ({ code: rawCode, action }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const participant = room.participants.get(socket.id);
    if (!participant) return;
    if (!room.permissions.allowWhiteboard && !participant.isHost) return;

    if (action.type === 'add') {
      room.whiteboardStrokes.push(action.stroke);
      if (room.whiteboardStrokes.length > 1000) {
        room.whiteboardStrokes = room.whiteboardStrokes.slice(-1000);
      }
    } else if (action.type === 'undo') {
      const idx = [...room.whiteboardStrokes]
        .reverse()
        .findIndex((s) => s.authorId === participant.userId || participant.isHost);
      if (idx !== -1) {
        const realIdx = room.whiteboardStrokes.length - 1 - idx;
        room.whiteboardStrokes.splice(realIdx, 1);
      }
    } else if (action.type === 'clear') {
      room.whiteboardStrokes = [];
    }

    socket.to(`room:${code}`).emit('whiteboard-updated', {
      action,
      strokes: room.whiteboardStrokes,
    });
  });

  // Recording state sync
  socket.on('recording-state', ({ code: rawCode, active }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room) return;
    const participant = room.participants.get(socket.id);
    if (!participant) return;
    room.recording = {
      active: Boolean(active),
      startedBy: active ? participant.name : null,
      startedAt: active ? Date.now() : null,
    };
    io.to(`room:${code}`).emit('recording-updated', room.recording);
  });

  const broadcastRoomSettings = (room, code) => {
    io.to(`room:${code}`).emit('room-settings-updated', {
      locked: room.locked,
      waitingRoomEnabled: room.waitingRoomEnabled,
      permissions: room.permissions,
      tempChatSeconds: room.tempChatSeconds,
      password: room.password,
    });
  };

  const setAllNonHostMicLock = (room, code, hostSocketId, lockMics, unmuteNow = false) => {
    room.permissions.allowMic = !lockMics;
    broadcastRoomSettings(room, code);
    for (const p of room.participants.values()) {
      if (p.socketId === hostSocketId) continue;
      p.micLocked = lockMics;
      const patch = { micLocked: lockMics };
      if (lockMics) {
        p.muted = true;
        patch.muted = true;
        io.to(p.socketId).emit('force-muted', { locked: true });
      } else if (unmuteNow) {
        p.muted = false;
        patch.muted = false;
        io.to(p.socketId).emit('force-unmuted');
      } else {
        io.to(p.socketId).emit('mic-unlocked');
      }
      io.to(`room:${code}`).emit('peer-updated', { socketId: p.socketId, patch });
    }
  };

  // Host Controls
  socket.on(
    'host-update-settings',
    ({ code: rawCode, locked, waitingRoomEnabled, permissions, tempChatSeconds, password }) => {
      const code = normalizeCode(rawCode);
      const room = liveRooms.get(code);
      if (!room || room.hostSocketId !== socket.id) return;
      if (typeof locked === 'boolean') room.locked = locked;
      if (typeof waitingRoomEnabled === 'boolean') room.waitingRoomEnabled = waitingRoomEnabled;
      if (typeof tempChatSeconds === 'number') {
        room.tempChatSeconds = Math.max(0, tempChatSeconds);
      }
      if (typeof password === 'string' && password.trim()) {
        room.password = password.trim();
        updateMeeting(code, { password: room.password });
      }
      const prevAllowMic = room.permissions.allowMic;
      if (permissions && typeof permissions === 'object') {
        room.permissions = { ...room.permissions, ...permissions };
      }
      if (prevAllowMic !== room.permissions.allowMic) {
        setAllNonHostMicLock(room, code, socket.id, !room.permissions.allowMic);
      } else {
        broadcastRoomSettings(room, code);
      }
    }
  );

  socket.on('host-mute-peer', ({ code: rawCode, targetSocketId }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;
    if (targetSocketId === 'all') {
      setAllNonHostMicLock(room, code, socket.id, true);
      return;
    }
    const target = room.participants.get(targetSocketId);
    if (target) {
      target.muted = true;
      target.micLocked = true;
      io.to(targetSocketId).emit('force-muted', { locked: true });
      io.to(`room:${code}`).emit('peer-updated', {
        socketId: targetSocketId,
        patch: { muted: true, micLocked: true },
      });
    }
  });

  socket.on('host-unmute-peer', ({ code: rawCode, targetSocketId, unmuteNow = false }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;
    if (targetSocketId === 'all') {
      setAllNonHostMicLock(room, code, socket.id, false, Boolean(unmuteNow));
      return;
    }
    const target = room.participants.get(targetSocketId);
    if (target) {
      target.micLocked = false;
      target.muted = false;
      io.to(targetSocketId).emit('force-unmuted');
      io.to(`room:${code}`).emit('peer-updated', {
        socketId: targetSocketId,
        patch: { muted: false, micLocked: false },
      });
    }
  });

  socket.on('host-cam-control', ({ code: rawCode, targetSocketId, videoOff }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;
    const nextOff = Boolean(videoOff);
    const eventName = nextOff ? 'force-cam-off' : 'force-cam-on';

    if (targetSocketId === 'all') {
      for (const p of room.participants.values()) {
        if (p.socketId !== socket.id) {
          p.videoOff = nextOff;
          io.to(p.socketId).emit(eventName);
          io.to(`room:${code}`).emit('peer-updated', {
            socketId: p.socketId,
            patch: { videoOff: nextOff },
          });
        }
      }
    } else {
      const target = room.participants.get(targetSocketId);
      if (target) {
        target.videoOff = nextOff;
        io.to(targetSocketId).emit(eventName);
        io.to(`room:${code}`).emit('peer-updated', {
          socketId: targetSocketId,
          patch: { videoOff: nextOff },
        });
      }
    }
  });

  socket.on('host-remove-peer', ({ code: rawCode, targetSocketId }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;
    const targetSocket = io.sockets.sockets.get(targetSocketId);
    if (targetSocket) {
      targetSocket.emit('removed-by-host', {
        reason: 'You were removed from the meeting by the host.',
      });
      targetSocket.leave(`room:${code}`);
    }
    room.participants.delete(targetSocketId);
    io.to(`room:${code}`).emit('peer-left', { socketId: targetSocketId });
  });

  socket.on('host-end-meeting', ({ code: rawCode }) => {
    const code = normalizeCode(rawCode);
    const room = liveRooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;
    io.to(`room:${code}`).emit('meeting-ended', {
      reason: 'The host ended the meeting for everyone.',
    });
    liveRooms.delete(code);
  });

  // Breakout Rooms
  socket.on('breakout-open', ({ code, rooms, durationMinutes }) => {
    const room = liveRooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;

    const endsAt = durationMinutes ? Date.now() + Number(durationMinutes) * 60 * 1000 : null;
    room.breakoutRooms = {
      active: true,
      rooms: rooms.map((r) => ({
        id: r.id,
        name: r.name,
        participantSocketIds: Array.isArray(r.participantSocketIds) ? r.participantSocketIds : [],
      })),
      endsAt,
    };

    for (const p of room.participants.values()) {
      const assigned = room.breakoutRooms.rooms.find((br) =>
        br.participantSocketIds.includes(p.socketId)
      );
      p.breakoutRoomId = assigned ? assigned.id : null;
    }

    io.to(`room:${code}`).emit('breakout-updated', {
      breakoutRooms: room.breakoutRooms,
      participants: serializeParticipants(room),
    });
  });

  socket.on('breakout-move-participant', ({ code, targetSocketId, breakoutRoomId }) => {
    const room = liveRooms.get(code);
    if (!room) return;
    const requester = room.participants.get(socket.id);
    if (!requester) return;
    // Allow host to move anyone, or participant to join a breakout room themselves
    if (room.hostSocketId !== socket.id && targetSocketId !== socket.id) return;

    const participant = room.participants.get(targetSocketId);
    if (!participant) return;

    for (const br of room.breakoutRooms.rooms) {
      br.participantSocketIds = br.participantSocketIds.filter((id) => id !== targetSocketId);
      if (br.id === breakoutRoomId) {
        br.participantSocketIds.push(targetSocketId);
      }
    }
    participant.breakoutRoomId = breakoutRoomId || null;

    io.to(`room:${code}`).emit('breakout-updated', {
      breakoutRooms: room.breakoutRooms,
      participants: serializeParticipants(room),
    });
  });

  socket.on('breakout-broadcast', ({ code, message }) => {
    const room = liveRooms.get(code);
    if (!room || room.hostSocketId !== socket.id || !message?.trim()) return;
    io.to(`room:${code}`).emit('breakout-announcement', {
      id: `ann-${Date.now()}`,
      message: message.trim(),
      timestamp: new Date().toISOString(),
    });
  });

  socket.on('breakout-close', ({ code }) => {
    const room = liveRooms.get(code);
    if (!room || room.hostSocketId !== socket.id) return;
    room.breakoutRooms = { active: false, rooms: [], endsAt: null };
    for (const p of room.participants.values()) {
      p.breakoutRoomId = null;
    }
    io.to(`room:${code}`).emit('breakout-updated', {
      breakoutRooms: room.breakoutRooms,
      participants: serializeParticipants(room),
    });
  });

  const handleDisconnect = () => {
    const waitingCode = socket.data.waitingRoomCode;
    if (waitingCode && liveRooms.has(waitingCode)) {
      const wRoom = liveRooms.get(waitingCode);
      wRoom.waitingRoom.delete(socket.id);
      emitRoomStateToHost(wRoom);
    }

    const code = socket.data.roomCode;
    if (!code || !liveRooms.has(code)) return;
    const room = liveRooms.get(code);
    if (!room.participants.has(socket.id)) return;

    const leavingParticipant = room.participants.get(socket.id);
    if (leavingParticipant) {
      const att = room.attendance.find((a) => a.userId === leavingParticipant.userId);
      if (att) {
        att.status = 'left';
        att.leftAt = new Date().toISOString();
        if (att.lastJoinedAt) {
          att.durationSeconds += Math.max(0, Math.floor((Date.now() - att.lastJoinedAt) / 1000));
          att.lastJoinedAt = null;
        }
      }
    }
    if (room.moods.delete(socket.id)) {
      io.to(`room:${code}`).emit('mood-updated', Array.from(room.moods.values()));
    }
    if (room.interpreterSocketId === socket.id) {
      room.interpreterSocketId = null;
      io.to(`room:${code}`).emit('interpreter-updated', null);
    }

    room.participants.delete(socket.id);
    io.to(`room:${code}`).emit('peer-left', { socketId: socket.id });
    io.to(`room:${code}`).emit('attendance-updated', room.attendance);

    if (room.participants.size === 0 && room.waitingRoom.size === 0) {
      liveRooms.delete(code);
      return;
    }

    if (room.hostSocketId === socket.id) {
      const next = room.participants.values().next().value;
      if (next) {
        next.isHost = true;
        room.hostSocketId = next.socketId;
        room.hostUserId = next.userId;
        io.to(`room:${code}`).emit('host-transferred', {
          newHostSocketId: next.socketId,
          newHostName: next.name,
        });
        emitRoomStateToHost(room);
      } else {
        room.hostSocketId = null;
      }
    }
  };

  socket.on('leave-room', () => {
    const code = socket.data.roomCode;
    handleDisconnect();
    if (code) socket.leave(`room:${code}`);
    socket.data.roomCode = null;
  });

  socket.on('disconnect', handleDisconnect);
});

// REST Endpoints
registerAuthRoutes(app);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'MeetSphere', timestamp: new Date().toISOString() });
});

app.get('/api/downloads', (_req, res) => {
  const releaseDir = path.join(__dirname, '..', 'release');
  const setupPath = path.join(releaseDir, 'MeetSphere Setup 1.0.0.exe');
  const portablePath = path.join(releaseDir, 'MeetSphere 1.0.0.exe');
  const hasSetup = fs.existsSync(setupPath);
  const hasPortable = fs.existsSync(portablePath);
  res.json({
    available: hasSetup || hasPortable,
    installerUrl: hasSetup ? '/downloads/MeetSphere-Setup.exe' : null,
    portableUrl: hasPortable ? '/downloads/MeetSphere-Portable.exe' : null,
  });
});

app.get('/downloads/MeetSphere-Setup.exe', (_req, res) => {
  const filePath = path.join(__dirname, '..', 'release', 'MeetSphere Setup 1.0.0.exe');
  if (!fs.existsSync(filePath)) return res.status(404).send('Installer not built yet.');
  res.download(filePath, 'MeetSphere Setup 1.0.0.exe');
});

app.get('/downloads/MeetSphere-Portable.exe', (_req, res) => {
  const filePath = path.join(__dirname, '..', 'release', 'MeetSphere 1.0.0.exe');
  if (!fs.existsSync(filePath)) return res.status(404).send('Portable executable not built yet.');
  res.download(filePath, 'MeetSphere 1.0.0.exe');
});

app.get('/api/server-info', (req, res) => {
  const addr = server.address();
  const activePort = typeof addr === 'object' && addr ? addr.port : PORT;
  const interfaces = os.networkInterfaces();
  const lanIps = [];
  for (const list of Object.values(interfaces)) {
    for (const iface of list || []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        lanIps.push(iface.address);
      }
    }
  }
  const tunnel = getTunnelStatus();
  const cfg = getTunnelConfig();
  res.json({
    port: activePort,
    hostname: os.hostname(),
    lanUrls: lanIps.map((ip) => `http://${ip}:${activePort}`),
    publicUrl: tunnel.publicUrl,
    canonicalUrl: cfg.customDomain || 'https://meetsphere.com',
    namedTunnelConfigured: Boolean(process.env.CLOUDFLARED_TUNNEL_TOKEN || cfg.namedTunnelToken),
    tunnelActive: tunnel.active,
    requestOrigin: `${req.protocol}://${req.get('host')}`,
  });
});

app.get('/api/tunnel/config', (_req, res) => {
  const cfg = getTunnelConfig();
  res.json({
    customDomain: cfg.customDomain,
    namedTunnelConfigured: Boolean(cfg.namedTunnelToken),
  });
});

app.post('/api/tunnel/config', async (req, res) => {
  const { customDomain, namedTunnelToken } = req.body || {};
  const saved = saveTunnelConfig({ customDomain, namedTunnelToken });
  if (namedTunnelToken !== undefined) {
    stopTunnel();
  }
  res.json({
    ok: true,
    customDomain: saved.customDomain,
    namedTunnelConfigured: Boolean(saved.namedTunnelToken),
  });
});

app.get('/api/tunnel/status', (_req, res) => {
  res.json(getTunnelStatus());
});

app.post('/api/tunnel/start', async (_req, res) => {
  try {
    const addr = server.address();
    const activePort = typeof addr === 'object' && addr ? addr.port : PORT;
    const status = await startTunnel(activePort);
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Unable to start public tunnel.' });
  }
});

app.post('/api/tunnel/stop', (_req, res) => {
  res.json(stopTunnel());
});

app.get('/api/meetings', (_req, res) => {
  res.json(listStore());
});

app.get('/api/meetings/:code', (req, res) => {
  const { code } = req.params;
  const scheduled = getMeetingByCode(code);
  const live = liveRooms.get(code);
  res.json({
    code,
    scheduled,
    live: live
      ? {
          participantCount: live.participants.size,
          locked: live.locked,
          waitingRoomEnabled: live.waitingRoomEnabled,
          title: live.title,
        }
      : null,
  });
});

app.post('/api/meetings', (req, res) => {
  const meeting = createMeeting({
    ...req.body,
    code: req.body?.code || generateMeetingCode(),
  });
  res.status(201).json(meeting);
});

app.patch('/api/meetings/:id', (req, res) => {
  const updated = updateMeeting(req.params.id, req.body || {});
  if (!updated) return res.status(404).json({ error: 'Meeting not found' });
  res.json(updated);
});

app.delete('/api/meetings/:id', (req, res) => {
  const ok = deleteMeeting(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Meeting not found' });
  res.json({ deleted: true });
});

app.get('/api/meetings/:code/ics', (req, res) => {
  const { code } = req.params;
  const scheduled = getMeetingByCode(code);
  const title = scheduled?.title || `MeetSphere Meeting (${code})`;
  const start = scheduled?.startTime ? new Date(scheduled.startTime) : new Date();
  const durationMins = scheduled?.durationMinutes || 45;
  const end = new Date(start.getTime() + durationMins * 60 * 1000);
  const toICSDate = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const tunnel = getTunnelStatus();
  const cfg = getTunnelConfig();
  const origin = req.headers.origin || `${req.protocol}://${req.get('host')}`;
  const icsBase =
    (tunnel.namedTunnelConfigured && cfg.customDomain) || tunnel.publicUrl || origin;
  const joinUrl = `${icsBase}/?join=${encodeURIComponent(code)}${
    scheduled?.password ? `&pwd=${encodeURIComponent(scheduled.password)}` : ''
  }`;

  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//MeetSphere//Video Conferencing//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${code}@meetsphere.app`,
    `DTSTAMP:${toICSDate(new Date())}`,
    `DTSTART:${toICSDate(start)}`,
    `DTEND:${toICSDate(end)}`,
    `SUMMARY:${title.replace(/\r?\n/g, ' ')}`,
    `DESCRIPTION:${(scheduled?.description || 'Join MeetSphere video meeting').replace(
      /\r?\n/g,
      '\\n'
    )}\\nJoin link: ${joinUrl}\\nMeeting code: ${code}${
      scheduled?.password ? `\\nMeeting password: ${scheduled.password}` : ''
    }`,
    `LOCATION:${joinUrl}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  res.setHeader('Content-Type', 'text/calendar; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="meetsphere-${code}.ics"`);
  res.send(ics);
});

app.post('/api/summarize', async (req, res) => {
  try {
    const { apiKey, ...payload } = req.body || {};
    const summary = await generateSummaryWithOptionalGemini(payload, apiKey);
    res.json(summary);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to generate summary' });
  }
});

app.post('/api/translate', async (req, res) => {
  try {
    const { text, targetLang, apiKey } = req.body || {};
    const result = await translateText(text, targetLang, apiKey);
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Translation failed' });
  }
});

app.post('/api/ai/assistant', async (req, res) => {
  try {
    const result = await answerAssistantQuestion(req.body || {});
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Assistant query failed' });
  }
});

app.post('/api/history', async (req, res) => {
  try {
    const { apiKey, ...record } = req.body || {};
    let summary = record.summary;
    if (!summary) {
      summary = await generateSummaryWithOptionalGemini(
        {
          title: record.title,
          transcript: record.transcript,
          chatMessages: record.chatMessages,
          participants: record.participants,
          durationSeconds: record.durationSeconds,
        },
        apiKey
      );
    }
    const saved = upsertHistoryRecord({
      id: record.id || `hist-${Date.now()}`,
      code: record.code,
      title: record.title || `MeetSphere (${record.code})`,
      startedAt: record.startedAt || new Date().toISOString(),
      endedAt: record.endedAt || new Date().toISOString(),
      durationSeconds: Number(record.durationSeconds) || 0,
      participants: Array.isArray(record.participants) ? record.participants : ['You'],
      chatCount: Number(record.chatCount) || 0,
      hasRecording: Boolean(record.hasRecording),
      recordingId: record.recordingId || null,
      transcript: Array.isArray(record.transcript) ? record.transcript : [],
      attendance: Array.isArray(record.attendance) ? record.attendance : [],
      autoNotes: Array.isArray(record.autoNotes) ? record.autoNotes : [],
      actionItems: Array.isArray(record.actionItems) ? record.actionItems : [],
      topics: Array.isArray(record.topics) ? record.topics : [],
      summary,
    });
    res.status(201).json(saved);
  } catch (err) {
    res.status(500).json({ error: err?.message || 'Failed to save meeting history' });
  }
});

app.delete('/api/history/:id', (req, res) => {
  const ok = deleteHistoryRecord(req.params.id);
  if (!ok) return res.status(404).json({ error: 'History record not found' });
  res.json({ deleted: true });
});

export function startServer({
  port = PORT,
  host = '0.0.0.0',
  dataDir,
  distDir = path.join(__dirname, '..', 'dist'),
} = {}) {
  if (dataDir) {
    process.env.MEETSPHERE_DATA_DIR = dataDir;
  }

  const candidateDistDirs = [distDir, path.resolve(process.cwd(), 'dist')];
  const effectiveDistDir = candidateDistDirs.find((dir) =>
    fs.existsSync(path.join(dir, 'index.html'))
  );

  if (effectiveDistDir) {
    app.use(express.static(effectiveDistDir));
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
      res.sendFile(path.join(effectiveDistDir, 'index.html'));
    });
  } else {
    app.get('*', (req, res) => {
      if (req.path.startsWith('/api')) return res.status(404).json({ error: 'Not found' });
      res.status(503).json({
        error: 'Frontend build (dist/index.html) not found. Run "npm run build" before starting the server.',
      });
    });
  }

  return new Promise((resolve, reject) => {
    const tempChatSweep = setInterval(() => {
      const now = Date.now();
      for (const room of liveRooms.values()) {
        if (room.chatMessages.some((m) => m.expiresAt && m.expiresAt <= now)) {
          room.chatMessages = room.chatMessages.filter((m) => !m.expiresAt || m.expiresAt > now);
          io.to(`room:${room.code}`).emit('chat-purged', room.chatMessages);
        }
      }
    }, 5000);
    server.once('close', () => clearInterval(tempChatSweep));

    server.once('error', reject);
    server.listen(port, host, () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      console.log(`MeetSphere server listening on http://localhost:${boundPort}`);
      resolve({ server, io, port: boundPort });
    });
  });
}

let isDirectEntry = false;
if (process.argv[1]) {
  try {
    isDirectEntry =
      fs.realpathSync(fileURLToPath(import.meta.url)) ===
      fs.realpathSync(process.argv[1]);
  } catch {
    isDirectEntry = import.meta.url === pathToFileURL(process.argv[1]).href;
  }
}

if (isDirectEntry) {
  void startServer();
}
