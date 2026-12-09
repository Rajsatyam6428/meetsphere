import { UserProfile } from '../types/meetsphere';

const PROFILE_STORAGE_KEY = 'meetsphere_profile_v1';
const AUTH_TOKEN_KEY = 'meetsphere_auth_token_v1';
const DB_NAME = 'meetsphere_recordings_db';
const DB_STORE = 'recordings';

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null): void {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // ignore
  }
}

const AVATAR_COLORS = [
  '#1A73E8',
  '#188038',
  '#D93025',
  '#E37400',
  '#8430CE',
  '#007B83',
  '#B06000',
];

const ENV_SERVER_URL = (import.meta.env.VITE_SERVER_URL || '').trim().replace(/\/+$/, '');
const DEFAULT_VERCEL_BACKEND_URL = 'https://meetsphere-production.up.railway.app';

function isLocalOrLanHost(host: string): boolean {
  const lower = host.toLowerCase();
  if (lower === 'localhost' || lower === '127.0.0.1' || lower === '0.0.0.0') return true;
  if (/^192\.168\.\d+\.\d+$/.test(lower)) return true;
  if (/^10\.\d+\.\d+\.\d+$/.test(lower)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(lower)) return true;
  return false;
}

export function normalizeServerUrl(input?: string): string {
  const trimmed = (input || '').trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let normalized = trimmed;
  if (!/^https?:\/\//i.test(normalized)) {
    const hostPart = normalized.split('/')[0].split(':')[0];
    normalized = `${isLocalOrLanHost(hostPart) ? 'http' : 'https'}://${normalized}`;
  }
  try {
    const parsed = new URL(normalized);
    const isRemoteTlsHost =
      /\.(up\.railway\.app|onrender\.com|vercel\.app|trycloudflare\.com)$/i.test(parsed.hostname) ||
      (typeof window !== 'undefined' &&
        window.location.protocol === 'https:' &&
        !isLocalOrLanHost(parsed.hostname));
    if (parsed.protocol === 'http:' && isRemoteTlsHost) {
      parsed.protocol = 'https:';
    }
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return normalized.replace(/\/+$/, '');
  }
}

export function getDefaultProfile(): UserProfile {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        userId: parsed.userId || `usr-${Math.random().toString(36).slice(2, 10)}`,
        name: parsed.name || 'Alex Morgan',
        email: parsed.email || 'alex.morgan@meetsphere.app',
        avatarColor: parsed.avatarColor || '#1A73E8',
        avatarUrl: parsed.avatarUrl || '',
        provider: parsed.provider || 'password',
        faceEnrolled: Boolean(parsed.faceEnrolled),
        preferredMicId: parsed.preferredMicId || '',
        preferredCamId: parsed.preferredCamId || '',
        preferredSpeakerId: parsed.preferredSpeakerId || '',
        noiseSuppression: parsed.noiseSuppression ?? true,
        virtualBackground: parsed.virtualBackground || 'none',
        captionLanguage: parsed.captionLanguage || 'en',
        moodConsent: Boolean(parsed.moodConsent),
        breakReminderMinutes: Number(parsed.breakReminderMinutes) || 0,
        geminiApiKey: parsed.geminiApiKey || '',
        serverUrl: parsed.serverUrl || ENV_SERVER_URL,
        turnUrl: parsed.turnUrl || '',
        turnUsername: parsed.turnUsername || '',
        turnCredential: parsed.turnCredential || '',
      };
    }
  } catch {
    // ignore
  }
  const initial: UserProfile = {
    userId: `usr-${Math.random().toString(36).slice(2, 10)}`,
    name: 'Alex Morgan',
    email: 'alex.morgan@meetsphere.app',
    avatarColor: AVATAR_COLORS[0],
    preferredMicId: '',
    preferredCamId: '',
    preferredSpeakerId: '',
    noiseSuppression: true,
    virtualBackground: 'none',
    captionLanguage: 'en',
    moodConsent: false,
    breakReminderMinutes: 0,
    geminiApiKey: '',
    serverUrl: ENV_SERVER_URL,
    turnUrl: '',
    turnUsername: '',
    turnCredential: '',
  };
  saveProfile(initial);
  return initial;
}

export function saveProfile(profile: UserProfile): void {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // ignore storage quota errors
  }
}

export function getInitials(name: string): string {
  const parts = (name || 'U').trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function getServerBaseUrl(overrideUrl?: string): string {
  const raw = normalizeServerUrl(
    overrideUrl || getDefaultProfile().serverUrl || ENV_SERVER_URL || ''
  );
  if (raw) {
    return raw;
  }
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    if (window.location.hostname.endsWith('.vercel.app')) {
      return DEFAULT_VERCEL_BACKEND_URL;
    }
    return '';
  }
  return 'http://localhost:3001';
}

export function getSocketBaseUrl(overrideUrl?: string): string | undefined {
  const base = getServerBaseUrl(overrideUrl);
  return base || undefined;
}

export function apiUrl(path: string, overrideUrl?: string): string {
  const base = getServerBaseUrl(overrideUrl);
  return `${base}${path.startsWith('/') ? path : `/${path}`}`;
}

export async function safeJson<T = any>(resp: Response): Promise<T> {
  const text = await resp.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    if (text.toLowerCase().includes('no tunnel')) {
      throw new Error(
        'The host’s Online Public Link has expired or closed. Ask the host to enable Online Link again and send the new link.'
      );
    }
    throw new Error(
      `Server returned an unexpected response (HTTP ${resp.status}). Make sure the MeetSphere host server is active.`
    );
  }
}

export const CANONICAL_PUBLIC_URL = 'https://meetsphere.com';

export function resolveEffectiveShareBase(opts: {
  namedTunnelConfigured?: boolean;
  canonicalUrl?: string;
  serverUrl?: string;
  publicUrl?: string | null;
  lanUrl?: string | null;
}): string {
  if (opts.namedTunnelConfigured && opts.canonicalUrl) {
    return opts.canonicalUrl.replace(/\/+$/, '');
  }
  const explicitServer = getServerBaseUrl(opts.serverUrl);
  if (explicitServer) {
    return explicitServer;
  }
  if (opts.publicUrl && !opts.publicUrl.includes('meetsphere.com')) {
    return opts.publicUrl.replace(/\/+$/, '');
  }
  if (opts.namedTunnelConfigured && opts.publicUrl) {
    return opts.publicUrl.replace(/\/+$/, '');
  }
  if (opts.lanUrl) {
    return opts.lanUrl.replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location.protocol.startsWith('http')) {
    return window.location.origin;
  }
  return 'http://localhost:3001';
}

export function buildMeetingShareUrl(
  code: string,
  password?: string,
  baseUrl?: string
): string {
  const fallback =
    typeof window !== 'undefined' && window.location.protocol.startsWith('http')
      ? window.location.origin
      : 'http://localhost:3001';
  const cleanBase = (baseUrl || fallback).trim().replace(/\/+$/, '');
  const params = new URLSearchParams({ join: code });
  if (password) params.set('pwd', password);
  return `${cleanBase}/?${params.toString()}`;
}

export async function shareOrCopyInvite(opts: {
  title: string;
  code: string;
  password?: string;
  shareUrl: string;
}): Promise<'shared' | 'copied'> {
  const lines = [
    `${opts.title}`,
    `Join MeetSphere: ${opts.shareUrl}`,
    `Meeting code: ${opts.code}`,
    ...(opts.password ? [`Password: ${opts.password}`] : []),
  ];
  const text = lines.join('\n');

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `MeetSphere: ${opts.title}`,
        text,
        url: opts.shareUrl,
      });
      return 'shared';
    } catch {
      // fall through to clipboard if share cancelled or unsupported
    }
  }

  await navigator.clipboard.writeText(text);
  return 'copied';
}

export function extractJoinTarget(input: string): {
  code: string;
  password?: string;
  serverOrigin?: string;
} | null {
  const trimmed = (input || '').trim();
  if (!trimmed) return null;

  // Support pasting an entire shared invite text block containing an invite URL or "Password: ..."
  const urlMatch = trimmed.match(/https?:\/\/[^\s]+|meetsphere:\/\/[^\s]+/i);
  const pwdTextMatch = trimmed.match(/(?:password|passcode|pwd)\s*[:=]\s*([a-z0-9]+)/i);
  const candidateInput = urlMatch ? urlMatch[0] : trimmed;

  // Handle meetsphere://join/xxx-yyyy-zzz?server=https://...&pwd=...
  if (/^meetsphere:\/\//i.test(candidateInput)) {
    try {
      const normalized = candidateInput.replace(/^meetsphere:\/\//i, 'https://meetsphere.local/');
      const url = new URL(normalized);
      const serverParam = url.searchParams.get('server') || undefined;
      const fromQuery = url.searchParams.get('join');
      const pwdParam = url.searchParams.get('pwd') || pwdTextMatch?.[1] || undefined;
      const parts = url.pathname.split('/').filter(Boolean);
      const candidate = fromQuery || parts[parts.length - 1];
      if (candidate && /^[a-z0-9-]{4,32}$/i.test(candidate)) {
        return {
          code: candidate.toLowerCase(),
          password: pwdParam,
          serverOrigin: serverParam,
        };
      }
    } catch {
      // fall through
    }
  }

  try {
    if (candidateInput.startsWith('http://') || candidateInput.startsWith('https://')) {
      const url = new URL(candidateInput);
      const fromQuery = url.searchParams.get('join');
      const pwdParam = url.searchParams.get('pwd') || pwdTextMatch?.[1] || undefined;
      const serverParam = url.searchParams.get('server') || undefined;
      const parts = url.pathname.split('/').filter(Boolean);
      const candidate = fromQuery || parts[parts.length - 1];
      if (candidate && /^[a-z0-9-]{4,32}$/i.test(candidate)) {
        const isCanonicalHost =
          url.hostname === 'meetsphere.com' || url.hostname === 'www.meetsphere.com';
        const isCurrentWindowHost =
          typeof window !== 'undefined' && window.location.origin === url.origin;
        return {
          code: candidate.toLowerCase(),
          password: pwdParam,
          serverOrigin:
            serverParam || (isCanonicalHost && !isCurrentWindowHost ? undefined : url.origin),
        };
      }
    }
  } catch {
    // fall through
  }

  const cleaned = trimmed.replace(/^\/?(room\/)?/i, '').replace(/\s+/g, '');
  if (/^[a-z0-9-]{4,32}$/i.test(cleaned)) {
    return { code: cleaned.toLowerCase(), password: pwdTextMatch?.[1] };
  }
  return null;
}

export function extractMeetingCode(input: string): string | null {
  return extractJoinTarget(input)?.code || null;
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${hrs}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatMeetingTimeRange(startIso: string, durationMinutes: number): string {
  const start = new Date(startIso);
  const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
  const opts: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' };
  return `${start.toLocaleTimeString([], opts)} – ${end.toLocaleTimeString([], opts)}`;
}

// IndexedDB helpers for persisting recorded WebM meeting files
function openRecordingsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(DB_STORE)) {
        db.createObjectStore(DB_STORE, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRecordingBlob(id: string, blob: Blob): Promise<void> {
  const db = await openRecordingsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put({ id, blob, createdAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function getRecordingBlob(id: string): Promise<Blob | null> {
  const db = await openRecordingsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readonly');
    const req = tx.objectStore(DB_STORE).get(id);
    req.onsuccess = () => resolve(req.result?.blob || null);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteRecordingBlob(id: string): Promise<void> {
  const db = await openRecordingsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
