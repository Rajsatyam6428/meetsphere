import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  User,
  ArrowRight,
  KeyRound,
  Globe,
  MonitorDown,
  ScanFace,
  Smartphone,
  X,
} from 'lucide-react';
import { MeetSphereLogo } from './MeetSphereLogo';
import { MobileAppModal } from './MobileAppModal';
import { AuthUser } from '../types/meetsphere';
import { apiUrl, getServerBaseUrl, normalizeServerUrl, safeJson } from '../utils/storage';
import { captureFaceDescriptor } from '../utils/faceDescriptor';

interface AuthScreenProps {
  serverUrl?: string;
  pendingJoinCode?: string | null;
  onAuthenticated: (result: { token: string; user: AuthUser }) => void;
  onContinueAsGuest?: () => void;
  onUpdateServerUrl?: (url: string) => void;
}

const GoogleIcon: React.FC = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const AuthScreen: React.FC<AuthScreenProps> = ({
  serverUrl,
  pendingJoinCode,
  onAuthenticated,
  onContinueAsGuest,
  onUpdateServerUrl,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [googleConfigured, setGoogleConfigured] = useState(false);
  const [googleModalMode, setGoogleModalMode] = useState<'closed' | 'local' | 'oauth-setup'>(
    'closed'
  );
  const [googleLocalName, setGoogleLocalName] = useState('');
  const [googleLocalEmail, setGoogleLocalEmail] = useState('');
  const [oauthClientId, setOauthClientId] = useState('');
  const [oauthClientSecret, setOauthClientSecret] = useState('');
  const [showServerInput, setShowServerInput] = useState(false);
  const [serverDraft, setServerDraft] = useState(serverUrl || '');

  useEffect(() => {
    setServerDraft(serverUrl || '');
  }, [serverUrl]);
  const [installerUrl, setInstallerUrl] = useState<string | null>(null);
  const [mobileModalOpen, setMobileModalOpen] = useState(false);
  const [faceModalOpen, setFaceModalOpen] = useState(false);
  const [faceBusy, setFaceBusy] = useState(false);
  const [faceError, setFaceError] = useState('');
  const faceVideoRef = useRef<HTMLVideoElement>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!faceModalOpen) {
      faceStreamRef.current?.getTracks().forEach((t) => t.stop());
      faceStreamRef.current = null;
      return;
    }
    setFaceError('');
    navigator.mediaDevices
      .getUserMedia({ video: { width: 480, height: 360 }, audio: false })
      .then((stream) => {
        faceStreamRef.current = stream;
        if (faceVideoRef.current) {
          faceVideoRef.current.srcObject = stream;
          void faceVideoRef.current.play().catch(() => {});
        }
      })
      .catch(() => {
        setFaceError('Camera access is required for Face Recognition Login.');
      });
    return () => {
      faceStreamRef.current?.getTracks().forEach((t) => t.stop());
      faceStreamRef.current = null;
    };
  }, [faceModalOpen]);

  const handleFaceLogin = async () => {
    if (!faceVideoRef.current) return;
    setFaceBusy(true);
    setFaceError('');
    try {
      const descriptor = captureFaceDescriptor(faceVideoRef.current);
      if (!descriptor) throw new Error('Camera frame not ready yet. Look at the camera and retry.');
      const resp = await fetch(apiUrl('/api/auth/face-login', serverUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ descriptor, email: email.trim() || undefined }),
      });
      const data = await safeJson<{ token: string; user: AuthUser; error?: string }>(resp);
      if (!resp.ok) throw new Error(data?.error || 'Face recognition did not match.');
      setFaceModalOpen(false);
      onAuthenticated({ token: data.token, user: data.user });
    } catch (err) {
      setFaceError(err instanceof Error ? err.message : 'Face verification failed.');
    } finally {
      setFaceBusy(false);
    }
  };

  useEffect(() => {
    fetch(apiUrl('/api/auth/config', serverUrl))
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg) setGoogleConfigured(Boolean(cfg.googleConfigured));
      })
      .catch(() => {});

    if (!window.meetsphereDesktop?.isDesktop) {
      fetch(apiUrl('/api/downloads', serverUrl))
        .then((r) => (r.ok ? r.json() : null))
        .then((dl) => {
          if (dl?.installerUrl) setInstallerUrl(dl.installerUrl);
        })
        .catch(() => {});
    }
  }, [serverUrl]);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'meetsphere-google-auth' && event.data?.token && event.data?.user) {
        onAuthenticated({ token: event.data.token, user: event.data.user });
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onAuthenticated]);

  const handlePasswordAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const payload =
        mode === 'login' ? { email, password } : { name, email, password };
      const resp = await fetch(apiUrl(endpoint, serverUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await safeJson<{ token: string; user: AuthUser; error?: string }>(resp);
      if (!resp.ok) {
        throw new Error(data?.error || 'Authentication failed.');
      }
      onAuthenticated({ token: data.token, user: data.user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      if (/failed to fetch|networkerror|load failed/i.test(msg)) {
        const target = getServerBaseUrl(serverUrl) || window.location.origin;
        setError(`Cannot connect to server (${target}). Ensure the URL uses https:// and the Railway server is running.`);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const launchRealGoogleOAuth = () => {
    const url = apiUrl('/api/auth/google/start', serverUrl);
    const width = 500;
    const height = 640;
    const left = window.screenX + (window.outerWidth - width) / 2;
    const top = window.screenY + (window.outerHeight - height) / 2;
    const popup = window.open(
      url,
      'meetsphere-google-signin',
      `width=${width},height=${height},left=${left},top=${top}`
    );
    if (!popup) {
      window.location.href = url;
    }
  };

  const handleGoogleButtonClick = () => {
    setError('');
    if (googleConfigured) {
      launchRealGoogleOAuth();
    } else {
      setGoogleModalMode('local');
    }
  };

  const handleSaveGoogleOAuthConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const resp = await fetch(apiUrl('/api/auth/google-config', serverUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: oauthClientId,
          clientSecret: oauthClientSecret,
        }),
      });
      const data = await safeJson<{ error?: string }>(resp);
      if (!resp.ok) throw new Error(data?.error || 'Failed to save Google OAuth config.');
      setGoogleConfigured(true);
      setGoogleModalMode('closed');
      launchRealGoogleOAuth();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to configure Google OAuth.');
    } finally {
      setLoading(false);
    }
  };

  const handleLocalGoogleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const resp = await fetch(apiUrl('/api/auth/google/local', serverUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: googleLocalName,
          email: googleLocalEmail,
        }),
      });
      const data = await safeJson<{ token: string; user: AuthUser; error?: string }>(resp);
      if (!resp.ok) throw new Error(data?.error || 'Google sign-in failed.');
      onAuthenticated({ token: data.token, user: data.user });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in.';
      if (/failed to fetch|networkerror|load failed/i.test(msg)) {
        const target = getServerBaseUrl(serverUrl) || window.location.origin;
        setError(`Cannot connect to server (${target}). Ensure the URL uses https:// and the Railway server is running.`);
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] bg-[#161B21] text-white flex flex-col justify-center items-center p-3 sm:p-4 animate-stage-enter">
      <div className="w-full max-w-[440px] rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl p-5 sm:p-8 space-y-5 sm:space-y-6 animate-modal-in">
        <div className="flex flex-col items-center text-center space-y-2">
          <MeetSphereLogo size="md" showTagline />
          <h1 className="text-xl font-semibold text-white pt-2">
            {mode === 'login' ? 'Sign in to MeetSphere' : 'Create your MeetSphere account'}
          </h1>
          <p className="text-sm text-[#8A96A3]">
            {pendingJoinCode
              ? `Sign in to join meeting ${pendingJoinCode}`
              : mode === 'login'
                ? 'Start and join video meetings from your PC or phone.'
                : 'Set up your profile for instant meetings and calendar sync.'}
          </p>
        </div>

        {error && (
          <div className="rounded-xl bg-[#FF5A5F]/15 border border-[#FF5A5F]/40 px-3.5 py-2.5 text-xs text-[#FF8A8E]">
            {error}
          </div>
        )}

        {googleModalMode === 'closed' ? (
          <>
            {/* Continue with Google & Face Recognition */}
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleGoogleButtonClick}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 px-4 py-2.5 rounded-xl border border-[#2D3743] bg-[#161B21] hover:border-[#15E8D8] text-sm font-medium text-white transition-colors cursor-pointer"
              >
                <GoogleIcon />
                Continue with Google
              </button>

              {mode === 'login' && (
                <button
                  type="button"
                  onClick={() => setFaceModalOpen(true)}
                  disabled={loading}
                  className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl border border-[#2D3743] bg-[#161B21] hover:border-[#15E8D8] text-sm font-medium text-white transition-colors cursor-pointer"
                >
                  <ScanFace className="w-4 h-4 text-[#15E8D8]" />
                  Sign in with Face Recognition
                </button>
              )}
            </div>

            <div className="relative flex items-center">
              <div className="flex-grow border-t border-[#2D3743]" />
              <span className="px-3 text-xs text-[#8A96A3] uppercase">or</span>
              <div className="flex-grow border-t border-[#2D3743]" />
            </div>

            <form onSubmit={handlePasswordAuth} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                    Full name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-[#8A96A3] absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#2D3743] bg-[#161B21] text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                  Email address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#8A96A3] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-10 pr-3.5 py-2.5 rounded-xl border border-[#2D3743] bg-[#161B21] text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#8A96A3] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter password'}
                    className="w-full pl-10 pr-10 py-2.5 rounded-xl border border-[#2D3743] bg-[#161B21] text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8A96A3] hover:text-white"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#15E8D8] hover:bg-[#12CFC0] text-[#0B1418] text-sm font-semibold inline-flex items-center justify-center gap-2 disabled:opacity-60 transition-colors cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    {mode === 'login' ? 'Sign in' : 'Create account'}
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            <div className="flex flex-col gap-2 text-center pt-1">
              <p className="text-xs text-[#8A96A3]">
                {mode === 'login' ? "Don't have an account?" : 'Already have an account?'}{' '}
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setMode((m) => (m === 'login' ? 'register' : 'login'));
                  }}
                  className="text-[#15E8D8] font-medium hover:underline"
                >
                  {mode === 'login' ? 'Create account' : 'Sign in'}
                </button>
              </p>

              {onContinueAsGuest && (
                <button
                  type="button"
                  onClick={onContinueAsGuest}
                  className="text-xs text-[#8A96A3] hover:text-white underline"
                >
                  Continue to meeting as guest
                </button>
              )}
            </div>
          </>
        ) : googleModalMode === 'local' ? (
          <form onSubmit={handleLocalGoogleSubmit} className="space-y-4">
            <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3.5 space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-white">
                <GoogleIcon />
                Sign in with Google
              </div>
              <p className="text-xs text-[#8A96A3] leading-relaxed">
                No Google OAuth Client ID is configured on this server yet. Enter your Google
                account details for local sign-in, or{' '}
                <button
                  type="button"
                  onClick={() => setGoogleModalMode('oauth-setup')}
                  className="text-[#15E8D8] font-medium hover:underline"
                >
                  connect a Google Cloud Client ID
                </button>
                .
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">Name</label>
              <input
                type="text"
                required
                value={googleLocalName}
                onChange={(e) => setGoogleLocalName(e.target.value)}
                placeholder="Your Google display name"
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2.5 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                Google email
              </label>
              <input
                type="email"
                required
                value={googleLocalEmail}
                onChange={(e) => setGoogleLocalEmail(e.target.value)}
                placeholder="name@gmail.com"
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2.5 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGoogleModalMode('closed')}
                className="px-4 py-2.5 rounded-xl border border-[#2D3743] bg-[#161B21] text-sm font-medium text-[#8A96A3] hover:text-white"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#15E8D8] hover:bg-[#12CFC0] text-[#0B1418] text-sm font-semibold"
              >
                {loading ? 'Signing in...' : 'Continue with Google'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleSaveGoogleOAuthConfig} className="space-y-4">
            <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3.5 space-y-1">
              <p className="flex items-center gap-1.5 text-sm font-medium text-white">
                <KeyRound className="w-4 h-4 text-[#15E8D8]" />
                Configure Google OAuth 2.0
              </p>
              <p className="text-xs text-[#8A96A3] leading-relaxed">
                Add the redirect URI{' '}
                <code className="text-[#15E8D8]">
                  {window.location.origin}/api/auth/google/callback
                </code>{' '}
                in Google Cloud Console, then enter your credentials below.
              </p>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                Google Client ID
              </label>
              <input
                type="text"
                required
                value={oauthClientId}
                onChange={(e) => setOauthClientId(e.target.value)}
                placeholder="123456789-xxx.apps.googleusercontent.com"
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                Google Client Secret
              </label>
              <input
                type="password"
                required
                value={oauthClientSecret}
                onChange={(e) => setOauthClientSecret(e.target.value)}
                placeholder="GOCSPX-..."
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGoogleModalMode('local')}
                className="px-4 py-2.5 rounded-xl border border-[#2D3743] bg-[#161B21] text-sm font-medium text-[#8A96A3] hover:text-white"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex-1 py-2.5 px-4 rounded-xl bg-[#15E8D8] hover:bg-[#12CFC0] text-[#0B1418] text-sm font-semibold"
              >
                Save & Sign in with Google
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Optional Server URL switcher & Desktop App download on Sign-In Screen */}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-center">
        {onUpdateServerUrl && (
          <div>
            {showServerInput ? (
              <div className="inline-flex items-center gap-2 bg-[#1E252C] border border-[#2D3743] rounded-xl px-3 py-2 shadow-sm">
                <Globe className="w-4 h-4 text-[#8A96A3]" />
                <input
                  type="url"
                  value={serverDraft}
                  onChange={(e) => setServerDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const normalized = normalizeServerUrl(serverDraft);
                      setServerDraft(normalized);
                      setError('');
                      onUpdateServerUrl(normalized);
                      setShowServerInput(false);
                    }
                  }}
                  placeholder="https://your-app.up.railway.app"
                  className="text-xs bg-transparent text-white placeholder-[#6E7A87] focus:outline-none w-56"
                />
                <button
                  type="button"
                  onClick={() => {
                    const normalized = normalizeServerUrl(serverDraft);
                    setServerDraft(normalized);
                    setError('');
                    onUpdateServerUrl(normalized);
                    setShowServerInput(false);
                  }}
                  className="text-xs font-semibold text-[#15E8D8] hover:underline"
                >
                  Apply
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setShowServerInput(true)}
                className="inline-flex items-center gap-1.5 text-xs text-[#8A96A3] hover:text-white"
              >
                <Globe className="w-3.5 h-3.5" />
                {serverUrl ? `Server: ${serverUrl}` : 'Connect to a custom MeetSphere server'}
              </button>
            )}
          </div>
        )}

        {installerUrl && (
          <a
            href={apiUrl(installerUrl, serverUrl)}
            download="MeetSphere Setup 1.0.0.exe"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15E8D8] hover:underline"
          >
            <MonitorDown className="w-3.5 h-3.5" />
            Download for Windows (.exe)
          </a>
        )}

        <button
          type="button"
          onClick={() => setMobileModalOpen(true)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15E8D8] hover:underline"
        >
          <Smartphone className="w-3.5 h-3.5" />
          Mobile App (QR)
        </button>
      </div>

      {faceModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-[2px] p-4">
          <div className="w-full max-w-sm rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl overflow-hidden animate-modal-in">
            <div className="px-5 py-3.5 border-b border-[#2D3743] flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                <ScanFace className="w-4 h-4 text-[#15E8D8]" />
                Face Recognition Login
              </h3>
              <button
                type="button"
                onClick={() => setFaceModalOpen(false)}
                className="p-1 rounded-xl text-[#8A96A3] hover:bg-[#252E37] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="aspect-video rounded-xl bg-[#161B21] overflow-hidden relative border border-[#2D3743]">
                <video
                  ref={faceVideoRef}
                  autoPlay
                  playsInline
                  muted
                  className="w-full h-full object-cover -scale-x-100"
                />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-32 h-40 rounded-full border-2 border-dashed border-[#15E8D8]/80" />
                </div>
              </div>
              {faceError && <p className="text-xs text-[#FF8A8E]">{faceError}</p>}
              <button
                type="button"
                disabled={faceBusy}
                onClick={() => void handleFaceLogin()}
                className="w-full py-2.5 rounded-xl bg-[#15E8D8] hover:bg-[#12CFC0] text-[#0B1418] text-sm font-semibold disabled:opacity-60"
              >
                {faceBusy ? 'Verifying...' : 'Verify Face & Sign In'}
              </button>
            </div>
          </div>
        </div>
      )}

      {mobileModalOpen && (
        <MobileAppModal serverUrl={serverUrl} onClose={() => setMobileModalOpen(false)} />
      )}
    </div>
  );
};
