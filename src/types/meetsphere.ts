export type VirtualBackgroundMode =
  | 'none'
  | 'blur-light'
  | 'blur-strong'
  | 'studio-light'
  | 'minimal-office'
  | 'deep-horizon';

export type VideoLayoutMode = 'auto' | 'grid' | 'spotlight' | 'sidebar';

export type AmbientMusicPreset = 'off' | 'lofi-pad' | 'soft-rain' | 'calm-chimes';

export interface AuthUser {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  avatarUrl?: string;
  provider?: 'password' | 'google' | 'google-local' | 'guest';
  faceEnrolled?: boolean;
}

export interface UserProfile {
  userId: string;
  name: string;
  email: string;
  avatarColor: string;
  avatarUrl?: string;
  provider?: string;
  faceEnrolled?: boolean;
  preferredMicId: string;
  preferredCamId: string;
  preferredSpeakerId: string;
  noiseSuppression: boolean;
  virtualBackground: VirtualBackgroundMode;
  captionLanguage: string;
  moodConsent: boolean;
  breakReminderMinutes: number;
  geminiApiKey: string;
  serverUrl: string;
  turnUrl: string;
  turnUsername: string;
  turnCredential: string;
}

export interface ScheduledMeeting {
  id: string;
  code: string;
  password?: string;
  title: string;
  description: string;
  startTime: string;
  durationMinutes: number;
  organizer: string;
  invitees: string[];
  waitingRoomEnabled: boolean;
  status: string;
  createdAt: string;
}

export interface AISummary {
  overview: string;
  topics: string[];
  decisions: string[];
  actionItems: string[];
  speakerHighlights?: { name: string; contributions: number }[];
  generatedAt: string;
  engine: string;
}

export interface TranscriptEntry {
  id: string;
  socketId?: string;
  speakerName: string;
  text: string;
  translatedText?: string;
  isFinal?: boolean;
  breakoutRoomId?: string | null;
  timestamp: string;
}

export interface AttendanceRecord {
  userId: string;
  name: string;
  avatarColor: string;
  role: string;
  firstJoinedAt: string;
  leftAt: string | null;
  durationSeconds: number;
  rejoinCount: number;
  status: 'active' | 'left';
}

export interface AutoNote {
  id: string;
  speakerName: string;
  text: string;
  pinned: boolean;
  timestamp: string;
}

export interface ActionItem {
  id: string;
  task: string;
  assignee: string;
  deadline: string;
  completed: boolean;
  createdAt: string;
}

export interface MeetingTopic {
  id: string;
  title: string;
  elapsedSeconds: number;
  activeSince: number | null;
}

export interface PollOption {
  id: string;
  text: string;
  isCorrect?: boolean;
  votes: string[];
}

export interface Poll {
  id: string;
  question: string;
  kind: 'poll' | 'quiz';
  options: PollOption[];
  closed: boolean;
  createdBy: string;
  createdAt: string;
}

export interface MoodEntry {
  socketId: string;
  name: string;
  mood: 'Focused' | 'Engaged' | 'Happy' | 'Curious' | 'Tired';
  engagement: number;
}

export type GameState =
  | null
  | {
      type: 'tictactoe';
      board: (string | null)[];
      turn: 'X' | 'O';
      playerX: string;
      playerO: string | null;
      winner: string | null;
    }
  | {
      type: 'trivia';
      questionIndex: number;
      scores: Record<string, number>;
      answeredBy: Record<string, Record<string, number>>;
    };

export interface HandshakeEvent {
  id: string;
  fromSocketId: string;
  fromName: string;
  toSocketId: string | null;
  toName: string;
}

export interface MeetingHistoryRecord {
  id: string;
  code: string;
  title: string;
  startedAt: string;
  endedAt: string;
  durationSeconds: number;
  participants: string[];
  chatCount: number;
  hasRecording: boolean;
  recordingId?: string | null;
  transcript: TranscriptEntry[];
  attendance?: AttendanceRecord[];
  autoNotes?: AutoNote[];
  actionItems?: ActionItem[];
  topics?: MeetingTopic[];
  summary?: AISummary;
}

export interface Participant {
  socketId: string;
  userId: string;
  name: string;
  avatarColor: string;
  isHost: boolean;
  muted: boolean;
  micLocked?: boolean;
  videoOff: boolean;
  handRaised: boolean;
  screenSharing: boolean;
  activeSpeaker: boolean;
  breakoutRoomId: string | null;
  joinedAt: number;
}

export interface WaitingGuest {
  socketId: string;
  userId: string;
  name: string;
  avatarColor: string;
  requestedAt: number;
}

export interface ChatMessage {
  id: string;
  senderSocketId: string;
  senderUserId: string;
  senderName: string;
  avatarColor: string;
  text: string;
  breakoutRoomId: string | null;
  expiresAt?: number | null;
  timestamp: string;
}

export interface RoomPermissions {
  allowScreenShare: boolean;
  allowChat: boolean;
  allowMic: boolean;
  allowVideo: boolean;
  allowWhiteboard: boolean;
}

export interface BreakoutRoom {
  id: string;
  name: string;
  participantSocketIds: string[];
}

export interface BreakoutState {
  active: boolean;
  rooms: BreakoutRoom[];
  endsAt: number | null;
}

export interface RecordingState {
  active: boolean;
  startedBy: string | null;
  startedAt: number | null;
}

export interface WhiteboardStroke {
  id: string;
  authorId: string;
  tool: 'pen' | 'highlighter' | 'line' | 'rect' | 'circle' | 'text' | 'eraser';
  color: string;
  size: number;
  points: { x: number; y: number }[];
  text?: string;
}

export interface FloatingReaction {
  id: string;
  socketId: string;
  senderName: string;
  emoji: string;
}
