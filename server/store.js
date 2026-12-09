import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function getDataDir() {
  return process.env.MEETSPHERE_DATA_DIR || path.join(__dirname, 'data');
}

function getStorePath() {
  return path.join(getDataDir(), 'store.json');
}

function ensureDataDir() {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function generateMeetingCode() {
  const chars = 'abcdefghijkmnpqrstuvwxyz';
  const seg = (len) =>
    Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  return `${seg(3)}-${seg(4)}-${seg(3)}`;
}

export function generateMeetingPassword() {
  return String(crypto.randomInt(100000, 999999));
}

function createInitialSeed() {
  const now = new Date();
  const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  tomorrow.setHours(10, 0, 0, 0);

  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  yesterday.setHours(14, 30, 0, 0);

  const twoDaysAgo = new Date(now.getTime() - 48 * 60 * 60 * 1000);
  twoDaysAgo.setHours(11, 0, 0, 0);

  return {
    meetings: [
      {
        id: 'mtg-upcoming-1',
        code: 'prd-sync-402',
        title: 'Weekly Product & Design Sync',
        description: 'Review Q4 onboarding milestones and accessibility checklist.',
        startTime: inTwoHours.toISOString(),
        durationMinutes: 45,
        organizer: 'You',
        invitees: ['alex@company.com', 'priya@company.com', 'marcus@company.com'],
        waitingRoomEnabled: false,
        password: '384920',
        status: 'scheduled',
        createdAt: now.toISOString(),
      },
      {
        id: 'mtg-upcoming-2',
        code: 'arch-rev-819',
        title: 'Platform Architecture Review',
        description: 'WebRTC SFU scaling evaluation and regional failover plan.',
        startTime: tomorrow.toISOString(),
        durationMinutes: 60,
        organizer: 'You',
        invitees: ['dev-platform@company.com', 'sre@company.com'],
        waitingRoomEnabled: true,
        password: '719402',
        status: 'scheduled',
        createdAt: now.toISOString(),
      },
    ],
    history: [
      {
        id: 'hist-1',
        code: 'des-crit-214',
        title: 'Design System Color & Typography Audit',
        startedAt: yesterday.toISOString(),
        endedAt: new Date(yesterday.getTime() + 38 * 60 * 1000).toISOString(),
        durationSeconds: 2280,
        participants: ['You', 'Elena Rostova', 'David Kim'],
        chatCount: 12,
        hasRecording: false,
        transcript: [
          {
            id: 't1',
            speakerName: 'Elena Rostova',
            text: 'Let us finalize the light surface palette and make sure contrast meets WCAG AA across every toolbar button.',
            timestamp: yesterday.toISOString(),
          },
          {
            id: 't2',
            speakerName: 'You',
            text: 'Agreed, we will use #1A73E8 for primary actions and keep the dark room surface at #202124.',
            timestamp: new Date(yesterday.getTime() + 120000).toISOString(),
          },
          {
            id: 't3',
            speakerName: 'David Kim',
            text: 'I will update the Figma tokens and open a PR for the shared button states by Thursday.',
            timestamp: new Date(yesterday.getTime() + 240000).toISOString(),
          },
        ],
        summary: {
          overview:
            'Reviewed the MeetSphere visual system across dashboard light mode and meeting room dark mode over a 38-minute session with 3 participants.',
          topics: ['Color contrast', 'Light & dark surfaces', 'Token synchronization'],
          decisions: [
            'Use #1A73E8 for primary actions and #202124 for the active meeting room surface.',
            'Enforce WCAG AA contrast across all bottom toolbar controls.',
          ],
          actionItems: [
            'David Kim: Update Figma tokens and open a PR for shared button states by Thursday.',
            'Elena Rostova: Verify responsive toolbar spacing on tablet viewports.',
          ],
          generatedAt: yesterday.toISOString(),
          engine: 'MeetSphere Intelligence',
        },
      },
      {
        id: 'hist-2',
        code: 'spr-plan-907',
        title: 'Sprint 14 Planning & Triage',
        startedAt: twoDaysAgo.toISOString(),
        endedAt: new Date(twoDaysAgo.getTime() + 50 * 60 * 1000).toISOString(),
        durationSeconds: 3000,
        participants: ['You', 'Priya Nair', 'Marcus Vance', 'Hannah Lee'],
        chatCount: 19,
        hasRecording: false,
        transcript: [
          {
            id: 't4',
            speakerName: 'Priya Nair',
            text: 'Audio noise suppression and virtual background toggles are ready for QA verification.',
            timestamp: twoDaysAgo.toISOString(),
          },
          {
            id: 't5',
            speakerName: 'Marcus Vance',
            text: 'We decided to prioritize breakout room timers before shipping the calendar export patch.',
            timestamp: new Date(twoDaysAgo.getTime() + 180000).toISOString(),
          },
        ],
        summary: {
          overview:
            'Aligned Sprint 14 priorities across 4 team members with focus on audio DSP, breakout rooms, and calendar export.',
          topics: ['Noise suppression QA', 'Breakout room timers', 'Calendar export'],
          decisions: [
            'Prioritize breakout room timers ahead of the calendar export patch.',
          ],
          actionItems: [
            'Priya Nair: Coordinate QA verification for noise suppression and virtual backgrounds.',
            'Hannah Lee: Finalize .ics timezone handling tests.',
          ],
          generatedAt: twoDaysAgo.toISOString(),
          engine: 'MeetSphere Intelligence',
        },
      },
    ],
    users: [],
    sessions: {},
    authConfig: {},
  };
}

function readStore() {
  ensureDataDir();
  const storePath = getStorePath();
  if (!fs.existsSync(storePath)) {
    const initial = createInitialSeed();
    fs.writeFileSync(storePath, JSON.stringify(initial, null, 2), 'utf8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      meetings: Array.isArray(parsed.meetings) ? parsed.meetings : [],
      history: Array.isArray(parsed.history) ? parsed.history : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
      authConfig:
        parsed.authConfig && typeof parsed.authConfig === 'object' ? parsed.authConfig : {},
      tunnelConfig:
        parsed.tunnelConfig && typeof parsed.tunnelConfig === 'object'
          ? parsed.tunnelConfig
          : { customDomain: 'https://meetsphere.com', namedTunnelToken: '' },
    };
  } catch {
    const initial = createInitialSeed();
    const fullInitial = {
      ...initial,
      users: [],
      sessions: {},
      authConfig: {},
      tunnelConfig: { customDomain: 'https://meetsphere.com', namedTunnelToken: '' },
    };
    fs.writeFileSync(storePath, JSON.stringify(fullInitial, null, 2), 'utf8');
    return fullInitial;
  }
}

function writeStore(data) {
  ensureDataDir();
  fs.writeFileSync(getStorePath(), JSON.stringify(data, null, 2), 'utf8');
}

export function listStore() {
  const data = readStore();
  let updated = false;
  for (const m of data.meetings) {
    if (!m.password) {
      m.password = generateMeetingPassword();
      updated = true;
    }
  }
  if (updated) writeStore(data);
  const meetings = [...data.meetings].sort(
    (a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  );
  const history = [...data.history].sort(
    (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
  );
  return { meetings, history };
}

export function getMeetingByCode(code) {
  const data = readStore();
  const m = data.meetings.find((item) => item.code === code) || null;
  if (m && !m.password) {
    m.password = generateMeetingPassword();
    writeStore(data);
  }
  return m;
}

export function createMeeting(payload) {
  const data = readStore();
  const now = new Date().toISOString();
  const meeting = {
    id: `mtg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code: payload.code || generateMeetingCode(),
    password: String(payload.password || '').trim() || generateMeetingPassword(),
    title: (payload.title || 'MeetSphere Meeting').trim(),
    description: (payload.description || '').trim(),
    startTime: payload.startTime || now,
    durationMinutes: Number(payload.durationMinutes) || 45,
    organizer: payload.organizer || 'You',
    invitees: Array.isArray(payload.invitees) ? payload.invitees : [],
    waitingRoomEnabled: Boolean(payload.waitingRoomEnabled),
    status: payload.status || 'scheduled',
    createdAt: now,
  };
  data.meetings.push(meeting);
  writeStore(data);
  return meeting;
}

export function updateMeeting(id, patch) {
  const data = readStore();
  const idx = data.meetings.findIndex((m) => m.id === id || m.code === id);
  if (idx === -1) return null;
  data.meetings[idx] = { ...data.meetings[idx], ...patch };
  writeStore(data);
  return data.meetings[idx];
}

export function deleteMeeting(id) {
  const data = readStore();
  const before = data.meetings.length;
  data.meetings = data.meetings.filter((m) => m.id !== id && m.code !== id);
  if (data.meetings.length === before) return false;
  writeStore(data);
  return true;
}

export function upsertHistoryRecord(record) {
  const data = readStore();
  const existingIdx = data.history.findIndex((h) => h.id === record.id);
  if (existingIdx !== -1) {
    data.history[existingIdx] = { ...data.history[existingIdx], ...record };
  } else {
    data.history.unshift(record);
  }
  data.history = data.history.slice(0, 50);
  writeStore(data);
  return record;
}

export function deleteHistoryRecord(id) {
  const data = readStore();
  const before = data.history.length;
  data.history = data.history.filter((h) => h.id !== id);
  if (data.history.length === before) return false;
  writeStore(data);
  return true;
}

export function getAuthConfig() {
  const data = readStore();
  return data.authConfig || {};
}

export function saveAuthConfig(patch) {
  const data = readStore();
  data.authConfig = { ...(data.authConfig || {}), ...patch };
  writeStore(data);
  return data.authConfig;
}

export function getTunnelConfig() {
  const data = readStore();
  return {
    customDomain: (data.tunnelConfig?.customDomain || 'https://meetsphere.com').replace(/\/+$/, ''),
    namedTunnelToken: data.tunnelConfig?.namedTunnelToken || '',
  };
}

export function saveTunnelConfig(patch) {
  const data = readStore();
  const cur = getTunnelConfig();
  data.tunnelConfig = {
    customDomain:
      patch.customDomain !== undefined
        ? String(patch.customDomain || 'https://meetsphere.com').trim().replace(/\/+$/, '') ||
          'https://meetsphere.com'
        : cur.customDomain,
    namedTunnelToken:
      patch.namedTunnelToken !== undefined
        ? String(patch.namedTunnelToken || '').trim()
        : cur.namedTunnelToken,
  };
  writeStore(data);
  return data.tunnelConfig;
}

export function findUserByEmail(email) {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return null;
  const data = readStore();
  return data.users.find((u) => u.email.toLowerCase() === normalized) || null;
}

export function findUserById(userId) {
  const data = readStore();
  return data.users.find((u) => u.userId === userId) || null;
}

export function listUsersWithFaceDescriptor() {
  const data = readStore();
  return data.users.filter((u) => Array.isArray(u.faceDescriptor) && u.faceDescriptor.length >= 16);
}

export function upsertUser(userRecord) {
  const data = readStore();
  const idx = data.users.findIndex(
    (u) =>
      u.userId === userRecord.userId ||
      u.email.toLowerCase() === userRecord.email.toLowerCase()
  );
  if (idx !== -1) {
    data.users[idx] = { ...data.users[idx], ...userRecord };
    writeStore(data);
    return data.users[idx];
  }
  data.users.push(userRecord);
  writeStore(data);
  return userRecord;
}

export function createSession(token, userId) {
  const data = readStore();
  data.sessions[token] = {
    userId,
    createdAt: new Date().toISOString(),
  };
  writeStore(data);
}

export function getSession(token) {
  if (!token) return null;
  const data = readStore();
  return data.sessions[token] || null;
}

export function deleteSession(token) {
  if (!token) return;
  const data = readStore();
  if (data.sessions[token]) {
    delete data.sessions[token];
    writeStore(data);
  }
}
