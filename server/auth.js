import crypto from 'node:crypto';
import {
  createSession,
  deleteSession,
  findUserByEmail,
  findUserById,
  getAuthConfig,
  getSession,
  listUsersWithFaceDescriptor,
  saveAuthConfig,
  upsertUser,
} from './store.js';

const AVATAR_COLORS = ['#1A73E8', '#188038', '#D93025', '#E37400', '#8430CE', '#007B83'];
const pendingOAuthStates = new Map();

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    userId: user.userId,
    name: user.name,
    email: user.email,
    avatarColor: user.avatarColor || '#1A73E8',
    avatarUrl: user.avatarUrl || '',
    provider: user.provider || 'password',
    faceEnrolled: Array.isArray(user.faceDescriptor) && user.faceDescriptor.length >= 16,
    createdAt: user.createdAt,
  };
}

function cosineSimilarity(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

function getGoogleCredentials() {
  const stored = getAuthConfig();
  const clientId = (process.env.GOOGLE_CLIENT_ID || stored.googleClientId || '').trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || stored.googleClientSecret || '').trim();
  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
  };
}

function extractBearerToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return null;
}

function getRequestOrigin(req) {
  const forwardedProto = req.headers['x-forwarded-proto'];
  const proto = typeof forwardedProto === 'string' ? forwardedProto.split(',')[0].trim() : req.protocol;
  return `${proto}://${req.get('host')}`;
}

export function registerAuthRoutes(app) {
  app.get('/api/auth/config', (_req, res) => {
    const creds = getGoogleCredentials();
    res.json({
      googleConfigured: creds.configured,
      googleClientId: creds.clientId ? `${creds.clientId.slice(0, 12)}...` : '',
    });
  });

  app.post('/api/auth/google-config', (req, res) => {
    const { clientId, clientSecret } = req.body || {};
    if (!clientId?.trim() || !clientSecret?.trim()) {
      return res.status(400).json({ error: 'Both Google Client ID and Client Secret are required.' });
    }
    saveAuthConfig({
      googleClientId: clientId.trim(),
      googleClientSecret: clientSecret.trim(),
    });
    res.json({ googleConfigured: true });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, password } = req.body || {};
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanName = (name || '').trim();

    if (!cleanName) {
      return res.status(400).json({ error: 'Please enter your full name.' });
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }

    const existing = findUserByEmail(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const user = upsertUser({
      userId: `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName,
      email: cleanEmail,
      passwordHash: hashPassword(String(password)),
      avatarColor: AVATAR_COLORS[Math.floor(Math.random() * AVATAR_COLORS.length)],
      avatarUrl: '',
      provider: 'password',
      createdAt: new Date().toISOString(),
    });

    const token = generateToken();
    createSession(token, user.userId);
    res.status(201).json({ token, user: sanitizeUser(user) });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    const cleanEmail = (email || '').trim().toLowerCase();
    const user = findUserByEmail(cleanEmail);

    if (!user) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }
    if (!user.passwordHash && user.provider === 'google') {
      return res.status(400).json({
        error: 'This account uses Google Sign-In. Click "Continue with Google" to sign in.',
      });
    }
    if (!verifyPassword(String(password || ''), user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid email or password.' });
    }

    const token = generateToken();
    createSession(token, user.userId);
    res.json({ token, user: sanitizeUser(user) });
  });

  // Local Google-profile sign-in when Google OAuth Client ID is not configured
  app.post('/api/auth/google/local', (req, res) => {
    const { name, email } = req.body || {};
    const cleanEmail = (email || '').trim().toLowerCase();
    const cleanName = (name || '').trim();

    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid Google email address.' });
    }

    const existing = findUserByEmail(cleanEmail);
    const user = upsertUser({
      userId: existing?.userId || `usr-${crypto.randomUUID().slice(0, 8)}`,
      name: cleanName || existing?.name || cleanEmail.split('@')[0],
      email: cleanEmail,
      passwordHash: existing?.passwordHash || '',
      avatarColor: existing?.avatarColor || '#1A73E8',
      avatarUrl: existing?.avatarUrl || '',
      provider: 'google-local',
      createdAt: existing?.createdAt || new Date().toISOString(),
    });

    const token = generateToken();
    createSession(token, user.userId);
    res.json({ token, user: sanitizeUser(user) });
  });

  // Real Google OAuth 2.0 Authorization Redirect
  app.get('/api/auth/google/start', (req, res) => {
    const creds = getGoogleCredentials();
    if (!creds.configured) {
      return res.status(400).send('Google OAuth is not configured on this server.');
    }

    const origin = getRequestOrigin(req);
    const redirectUri = `${origin}/api/auth/google/callback`;
    const state = crypto.randomBytes(20).toString('hex');
    pendingOAuthStates.set(state, { redirectUri, createdAt: Date.now() });

    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      access_type: 'online',
      prompt: 'select_account',
      state,
    });

    res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  });

  // Real Google OAuth 2.0 Callback
  app.get('/api/auth/google/callback', async (req, res) => {
    const { code, state, error } = req.query;
    if (error || !code || !state) {
      return res.status(400).send(`Google sign-in failed: ${error || 'Missing authorization code'}`);
    }

    const pending = pendingOAuthStates.get(String(state));
    pendingOAuthStates.delete(String(state));
    if (!pending) {
      return res.status(400).send('Invalid or expired OAuth state. Please try signing in again.');
    }

    const creds = getGoogleCredentials();
    try {
      const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: String(code),
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          redirect_uri: pending.redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      const tokenData = await tokenResp.json();
      if (!tokenResp.ok || !tokenData.access_token) {
        return res.status(400).send(`Google token exchange failed: ${tokenData.error_description || tokenData.error || 'Unknown error'}`);
      }

      const userResp = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${tokenData.access_token}` },
      });
      const googleProfile = await userResp.json();
      if (!userResp.ok || !googleProfile.email) {
        return res.status(400).send('Unable to read Google profile information.');
      }

      const existing = findUserByEmail(googleProfile.email);
      const user = upsertUser({
        userId: existing?.userId || `usr-${crypto.randomUUID().slice(0, 8)}`,
        name: googleProfile.name || existing?.name || googleProfile.email.split('@')[0],
        email: googleProfile.email.toLowerCase(),
        passwordHash: existing?.passwordHash || '',
        avatarColor: existing?.avatarColor || '#1A73E8',
        avatarUrl: googleProfile.picture || existing?.avatarUrl || '',
        provider: 'google',
        createdAt: existing?.createdAt || new Date().toISOString(),
      });

      const sessionToken = generateToken();
      createSession(sessionToken, user.userId);
      const safeUser = sanitizeUser(user);

      // Deliver token to opener popup OR redirect back to app root
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.send(`<!doctype html>
<html>
  <head><title>Signing in to MeetSphere...</title></head>
  <body style="font-family: Inter, sans-serif; display:flex; align-items:center; justify-content:center; height:100vh; margin:0; background:#F8FAFD; color:#202124;">
    <p>Signed in as ${safeUser.email}. Returning to MeetSphere...</p>
    <script>
      (function () {
        var payload = ${JSON.stringify({ type: 'meetsphere-google-auth', token: sessionToken, user: safeUser })};
        if (window.opener && !window.opener.closed) {
          window.opener.postMessage(payload, '*');
          window.close();
        } else {
          window.location.replace('/?authToken=' + encodeURIComponent(payload.token));
        }
      })();
    </script>
  </body>
</html>`);
    } catch (err) {
      res.status(500).send(`Google sign-in error: ${err?.message || 'Unexpected error'}`);
    }
  });

  app.get('/api/auth/me', (req, res) => {
    const token = extractBearerToken(req);
    const session = getSession(token);
    if (!session) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    const user = findUserById(session.userId);
    if (!user) {
      return res.status(401).json({ error: 'Session user no longer exists' });
    }
    res.json({ user: sanitizeUser(user) });
  });

  app.patch('/api/auth/me', (req, res) => {
    const token = extractBearerToken(req);
    const session = getSession(token);
    if (!session) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    const existing = findUserById(session.userId);
    if (!existing) {
      return res.status(404).json({ error: 'User not found' });
    }
    const { name, avatarColor } = req.body || {};
    const updated = upsertUser({
      ...existing,
      name: typeof name === 'string' && name.trim() ? name.trim() : existing.name,
      avatarColor: typeof avatarColor === 'string' && avatarColor ? avatarColor : existing.avatarColor,
    });
    res.json({ user: sanitizeUser(updated) });
  });

  app.post('/api/auth/face-enroll', (req, res) => {
    const token = extractBearerToken(req);
    const session = getSession(token);
    if (!session) return res.status(401).json({ error: 'Not authenticated' });
    const existing = findUserById(session.userId);
    if (!existing) return res.status(404).json({ error: 'User not found' });

    const { descriptor } = req.body || {};
    if (!Array.isArray(descriptor) || descriptor.length < 16) {
      return res.status(400).json({ error: 'Valid face descriptor is required.' });
    }
    const cleanDesc = descriptor.slice(0, 256).map((n) => Number(n) || 0);
    const updated = upsertUser({
      ...existing,
      faceDescriptor: cleanDesc,
    });
    res.json({ user: sanitizeUser(updated) });
  });

  app.post('/api/auth/face-login', (req, res) => {
    const { descriptor, email } = req.body || {};
    if (!Array.isArray(descriptor) || descriptor.length < 16) {
      return res.status(400).json({ error: 'Could not capture face descriptor.' });
    }

    const candidates = listUsersWithFaceDescriptor().filter((u) =>
      email ? u.email.toLowerCase() === String(email).trim().toLowerCase() : true
    );
    if (candidates.length === 0) {
      return res.status(404).json({
        error: 'No enrolled Face ID found. Sign in once and enroll Face ID in Settings → Profile.',
      });
    }

    let bestUser = null;
    let bestScore = -1;
    for (const candidate of candidates) {
      const score = cosineSimilarity(descriptor, candidate.faceDescriptor);
      if (score > bestScore) {
        bestScore = score;
        bestUser = candidate;
      }
    }

    if (!bestUser || bestScore < 0.88) {
      return res.status(401).json({
        error: `Face verification did not match (${Math.round(Math.max(0, bestScore) * 100)}% match). Try better lighting or sign in with email/Google.`,
      });
    }

    const token = generateToken();
    createSession(token, bestUser.userId);
    res.json({
      token,
      user: sanitizeUser(bestUser),
      confidence: Math.round(bestScore * 100),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    deleteSession(token);
    res.json({ ok: true });
  });
}
