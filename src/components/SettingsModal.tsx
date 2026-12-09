import React, { useEffect, useRef, useState } from 'react';
import { Mic, Video, Volume2, Sparkles, User, X, Check, Globe, ScanFace } from 'lucide-react';
import { UserProfile, VirtualBackgroundMode } from '../types/meetsphere';
import { apiUrl, getAuthToken, safeJson } from '../utils/storage';
import { captureFaceDescriptor } from '../utils/faceDescriptor';
import { TRANSLATION_LANGUAGES } from './room/AIHubPanel';

interface SettingsModalProps {
  profile: UserProfile;
  onSave: (updated: UserProfile) => void;
  onClose: () => void;
}

const AVATAR_SWATCHES = [
  '#1A73E8',
  '#188038',
  '#D93025',
  '#E37400',
  '#8430CE',
  '#007B83',
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ profile, onSave, onClose }) => {
  const [draft, setDraft] = useState<UserProfile>(profile);
  const [mics, setMics] = useState<MediaDeviceInfo[]>([]);
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [speakers, setSpeakers] = useState<MediaDeviceInfo[]>([]);
  const [activeTab, setActiveTab] = useState<'profile' | 'audio-video' | 'network' | 'ai'>(
    'profile'
  );
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [canonicalDomain, setCanonicalDomain] = useState<string>('https://meetsphere.com');
  const [namedTunnelToken, setNamedTunnelToken] = useState<string>('');
  const [namedTunnelConfigured, setNamedTunnelConfigured] = useState<boolean>(false);
  const [tunnelConfigSaved, setTunnelConfigSaved] = useState<boolean>(false);
  const [tunnelBusy, setTunnelBusy] = useState(false);
  const [enrollingFace, setEnrollingFace] = useState(false);
  const [faceMessage, setFaceMessage] = useState('');
  const faceVideoRef = useRef<HTMLVideoElement>(null);
  const faceStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!enrollingFace) {
      faceStreamRef.current?.getTracks().forEach((t) => t.stop());
      faceStreamRef.current = null;
      return;
    }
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
        setFaceMessage('Camera access denied.');
        setEnrollingFace(false);
      });
    return () => {
      faceStreamRef.current?.getTracks().forEach((t) => t.stop());
      faceStreamRef.current = null;
    };
  }, [enrollingFace]);

  const handleEnrollFace = async () => {
    if (!faceVideoRef.current) return;
    const token = getAuthToken();
    if (!token) {
      setFaceMessage('Please sign in with an account first to enroll Face ID.');
      return;
    }
    const descriptor = captureFaceDescriptor(faceVideoRef.current);
    if (!descriptor) {
      setFaceMessage('Camera frame not ready yet.');
      return;
    }
    const resp = await fetch(apiUrl('/api/auth/face-enroll', draft.serverUrl), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ descriptor }),
    });
    const data = await safeJson<{ user?: { faceEnrolled?: boolean }; error?: string }>(resp);
    if (resp.ok) {
      setDraft((d) => ({ ...d, faceEnrolled: true }));
      setEnrollingFace(false);
      setFaceMessage('Face ID enrolled! You can now use Face Recognition Login.');
    } else {
      setFaceMessage(data?.error || 'Could not enroll Face ID.');
    }
  };

  useEffect(() => {
    fetch(apiUrl('/api/server-info', draft.serverUrl))
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (info?.lanUrls) setLanUrls(info.lanUrls);
        if (info?.publicUrl) setPublicUrl(info.publicUrl);
        if (info?.canonicalUrl) setCanonicalDomain(info.canonicalUrl);
        if (typeof info?.namedTunnelConfigured === 'boolean') {
          setNamedTunnelConfigured(info.namedTunnelConfigured);
        }
      })
      .catch(() => {});
  }, [draft.serverUrl]);

  const togglePublicTunnel = async () => {
    setTunnelBusy(true);
    try {
      const endpoint = publicUrl ? '/api/tunnel/stop' : '/api/tunnel/start';
      const resp = await fetch(apiUrl(endpoint, draft.serverUrl), { method: 'POST' });
      const data = await safeJson<{ publicUrl?: string | null }>(resp);
      if (resp.ok) setPublicUrl(data.publicUrl || null);
    } finally {
      setTunnelBusy(false);
    }
  };

  useEffect(() => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    navigator.mediaDevices
      .enumerateDevices()
      .then((devices) => {
        setMics(devices.filter((d) => d.kind === 'audioinput'));
        setCams(devices.filter((d) => d.kind === 'videoinput'));
        setSpeakers(devices.filter((d) => d.kind === 'audiooutput'));
      })
      .catch(() => {});
  }, []);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      name: draft.name.trim() || 'Alex Morgan',
      email: draft.email.trim() || 'alex@meetsphere.app',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-[2px] p-0 sm:p-4 transition-opacity">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="User profile and settings"
        className="w-full max-w-2xl rounded-t-2xl sm:rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] sm:max-h-[90vh] animate-sheet-up sm:animate-modal-in"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#2D3743]">
          <h2 className="text-lg font-semibold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1.5 rounded-xl text-[#8A96A3] hover:bg-[#252E37] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="flex flex-col flex-1 overflow-hidden">
          <div className="flex flex-1 overflow-hidden flex-col sm:flex-row">
            {/* Left category tabs */}
            <nav className="sm:w-48 border-b sm:border-b-0 sm:border-r border-[#2D3743] p-2.5 sm:p-3 flex sm:flex-col gap-1 bg-[#161B21] overflow-x-auto sm:overflow-visible shrink-0">
              <button
                type="button"
                onClick={() => setActiveTab('profile')}
                className={`flex items-center gap-2 px-3 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium text-left whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'profile'
                    ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                    : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
                }`}
              >
                <User className="w-4 h-4 shrink-0" />
                Profile
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('audio-video')}
                className={`flex items-center gap-2 px-3 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium text-left whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'audio-video'
                    ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                    : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
                }`}
              >
                <Video className="w-4 h-4 shrink-0" />
                Audio & Video
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('network')}
                className={`flex items-center gap-2 px-3 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium text-left whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'network'
                    ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                    : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
                }`}
              >
                <Globe className="w-4 h-4 shrink-0" />
                Server & Network
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ai')}
                className={`flex items-center gap-2 px-3 py-2 sm:py-2.5 rounded-xl text-xs sm:text-sm font-medium text-left whitespace-nowrap shrink-0 transition-colors ${
                  activeTab === 'ai'
                    ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                    : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                AI Intelligence
              </button>
            </nav>

            {/* Right panel */}
            <div className="flex-1 p-6 overflow-y-auto space-y-5">
              {activeTab === 'profile' && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                      Display name
                    </label>
                    <input
                      type="text"
                      value={draft.name}
                      onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white focus:border-[#15E8D8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                      Email address
                    </label>
                    <input
                      type="email"
                      value={draft.email}
                      onChange={(e) => setDraft({ ...draft, email: e.target.value })}
                      className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white focus:border-[#15E8D8] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#8A96A3] mb-2">
                      Avatar color
                    </label>
                    <div className="flex items-center gap-2.5">
                      {AVATAR_SWATCHES.map((color) => (
                        <button
                          key={color}
                          type="button"
                          onClick={() => setDraft({ ...draft, avatarColor: color })}
                          style={{ backgroundColor: color }}
                          aria-label={`Select color ${color}`}
                          className="w-8 h-8 rounded-full flex items-center justify-center text-white ring-offset-2 ring-offset-[#1E252C] transition-all"
                        >
                          {draft.avatarColor === color && <Check className="w-4 h-4" />}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#2D3743] space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-sm font-medium text-white flex items-center gap-1.5">
                          <ScanFace className="w-4 h-4 text-[#15E8D8]" />
                          Face Recognition Login
                        </p>
                        <p className="text-xs text-[#8A96A3]">
                          {draft.faceEnrolled
                            ? 'Face ID is enrolled on this account.'
                            : 'Optional biometric sign-in using your webcam.'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setFaceMessage('');
                          setEnrollingFace((v) => !v);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#2D3743] bg-[#161B21] text-xs font-medium text-[#15E8D8] hover:border-[#15E8D8]"
                      >
                        {enrollingFace ? 'Cancel' : draft.faceEnrolled ? 'Re-enroll' : 'Enroll Face ID'}
                      </button>
                    </div>
                    {enrollingFace && (
                      <div className="space-y-2 rounded-xl border border-[#2D3743] p-3 bg-[#161B21]">
                        <video
                          ref={faceVideoRef}
                          autoPlay
                          playsInline
                          muted
                          className="w-full max-h-44 rounded-lg bg-black object-cover -scale-x-100"
                        />
                        <button
                          type="button"
                          onClick={() => void handleEnrollFace()}
                          className="w-full py-2 rounded-lg bg-[#15E8D8] text-[#0B1418] text-xs font-semibold"
                        >
                          Capture & Save Face ID
                        </button>
                      </div>
                    )}
                    {faceMessage && <p className="text-xs text-[#15E8D8]">{faceMessage}</p>}
                  </div>
                </>
              )}

              {activeTab === 'audio-video' && (
                <>
                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#8A96A3] mb-1.5">
                      <Mic className="w-3.5 h-3.5" /> Microphone
                    </label>
                    <select
                      value={draft.preferredMicId}
                      onChange={(e) => setDraft({ ...draft, preferredMicId: e.target.value })}
                      className="w-full rounded-xl border border-[#2D3743] px-3 py-2 text-sm text-white bg-[#161B21] focus:border-[#15E8D8] focus:outline-none"
                    >
                      <option value="">System Default Microphone</option>
                      {mics.map((m, idx) => (
                        <option key={m.deviceId || idx} value={m.deviceId}>
                          {m.label || `Microphone ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#8A96A3] mb-1.5">
                      <Volume2 className="w-3.5 h-3.5" /> Speakers
                    </label>
                    <select
                      value={draft.preferredSpeakerId}
                      onChange={(e) => setDraft({ ...draft, preferredSpeakerId: e.target.value })}
                      className="w-full rounded-xl border border-[#2D3743] px-3 py-2 text-sm text-white bg-[#161B21] focus:border-[#15E8D8] focus:outline-none"
                    >
                      <option value="">System Default Speakers</option>
                      {speakers.map((s, idx) => (
                        <option key={s.deviceId || idx} value={s.deviceId}>
                          {s.label || `Speaker ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="flex items-center gap-1.5 text-xs font-medium text-[#8A96A3] mb-1.5">
                      <Video className="w-3.5 h-3.5" /> Camera
                    </label>
                    <select
                      value={draft.preferredCamId}
                      onChange={(e) => setDraft({ ...draft, preferredCamId: e.target.value })}
                      className="w-full rounded-xl border border-[#2D3743] px-3 py-2 text-sm text-white bg-[#161B21] focus:border-[#15E8D8] focus:outline-none"
                    >
                      <option value="">System Default Camera</option>
                      {cams.map((c, idx) => (
                        <option key={c.deviceId || idx} value={c.deviceId}>
                          {c.label || `Camera ${idx + 1}`}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center justify-between rounded-xl border border-[#2D3743] bg-[#161B21]/60 px-4 py-3 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-white">Noise suppression</p>
                      <p className="text-xs text-[#8A96A3]">
                        Filter ambient background noise via real-time Web Audio DSP.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.noiseSuppression}
                      onChange={(e) => setDraft({ ...draft, noiseSuppression: e.target.checked })}
                      className="h-4 w-4 accent-[#15E8D8]"
                    />
                  </label>

                  <div>
                    <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                      Default virtual background
                    </label>
                    <select
                      value={draft.virtualBackground}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          virtualBackground: e.target.value as VirtualBackgroundMode,
                        })
                      }
                      className="w-full rounded-xl border border-[#2D3743] px-3 py-2 text-sm text-white bg-[#161B21] focus:border-[#15E8D8] focus:outline-none"
                    >
                      <option value="none">None (original camera)</option>
                      <option value="blur-light">Slight background blur</option>
                      <option value="blur-strong">Strong background blur</option>
                      <option value="studio-light">Light Studio</option>
                      <option value="minimal-office">Minimal Office</option>
                      <option value="deep-horizon">Evening Horizon</option>
                    </select>
                  </div>
                </>
              )}

              {activeTab === 'network' && (
                <div className="space-y-4">
                  <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-4">
                    <p className="text-sm font-medium text-white">
                      Connect across PCs & networks
                    </p>
                    <p className="text-xs text-[#8A96A3] mt-1 leading-relaxed">
                      Leave blank to use this PC&apos;s built-in server. To connect with others on a
                      different PC, enter a shared MeetSphere Server URL (e.g. a hosted server or
                      the host&apos;s LAN IP URL), or paste their full invite link directly into
                      Join.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                      Signaling Server URL (optional)
                    </label>
                    <input
                      type="url"
                      value={draft.serverUrl}
                      onChange={(e) => setDraft({ ...draft, serverUrl: e.target.value })}
                      placeholder="http://localhost:3001 or https://meet.yourdomain.com"
                      className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                    />
                  </div>

                  {!draft.serverUrl && (
                    <div className="rounded-xl border border-[#2D3743] bg-[#161B21]/60 p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-medium text-white">
                            Fixed Share Link &amp; Permanent Tunnel
                          </p>
                          <p className="text-[11px] text-[#8A96A3]">
                            {namedTunnelConfigured
                              ? `Fixed domain active (${canonicalDomain}) — stays constant across restarts & devices.`
                              : 'Use Online Link for quick sharing, or add a Cloudflare Named Tunnel Token below to bind your own fixed domain (e.g. https://meetsphere.com) permanently.'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={tunnelBusy}
                          onClick={() => void togglePublicTunnel()}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold shrink-0 ${
                            publicUrl
                              ? 'bg-[#15E8D8]/15 text-[#15E8D8] border border-[#15E8D8]/30'
                              : 'bg-[#15E8D8] text-[#0B1418] hover:bg-[#12CFC0]'
                          }`}
                        >
                          {tunnelBusy ? 'Starting...' : publicUrl ? 'Stop' : 'Enable'}
                        </button>
                      </div>
                      {publicUrl && (
                        <p className="text-xs font-mono text-[#15E8D8] break-all">{publicUrl}</p>
                      )}
                      <div className="pt-2 border-t border-[#2D3743] space-y-2">
                        <input
                          type="url"
                          value={canonicalDomain}
                          onChange={(e) => setCanonicalDomain(e.target.value)}
                          placeholder="https://meetsphere.com"
                          className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3 py-1.5 text-xs font-mono text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                        />
                        <div className="flex items-center gap-2">
                          <input
                            type="password"
                            value={namedTunnelToken}
                            onChange={(e) => setNamedTunnelToken(e.target.value)}
                            placeholder="Optional Cloudflare Named Tunnel Token (for fixed domain)"
                            className="flex-1 rounded-xl border border-[#2D3743] bg-[#161B21] px-3 py-1.5 text-xs text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const resp = await fetch(apiUrl('/api/tunnel/config', draft.serverUrl), {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify({
                                  customDomain: canonicalDomain.trim() || 'https://meetsphere.com',
                                  ...(namedTunnelToken.trim()
                                    ? { namedTunnelToken: namedTunnelToken.trim() }
                                    : {}),
                                }),
                              });
                              if (resp.ok) {
                                const data = await safeJson<{
                                  customDomain: string;
                                  namedTunnelConfigured: boolean;
                                }>(resp);
                                setCanonicalDomain(data.customDomain);
                                setNamedTunnelConfigured(data.namedTunnelConfigured);
                                setNamedTunnelToken('');
                                setTunnelConfigSaved(true);
                                setTimeout(() => setTunnelConfigSaved(false), 2000);
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#252E37] border border-[#2D3743] text-xs font-medium text-[#15E8D8] hover:border-[#15E8D8] shrink-0"
                          >
                            {tunnelConfigSaved ? 'Saved!' : 'Save domain'}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {lanUrls.length > 0 && (
                    <div className="rounded-xl border border-[#2D3743] bg-[#161B21]/60 p-3.5 space-y-1.5">
                      <p className="text-xs font-medium text-white">
                        Your PC&apos;s LAN address(es) for same-Wi-Fi peers:
                      </p>
                      {lanUrls.map((url) => (
                        <p key={url} className="text-xs font-mono text-[#15E8D8]">
                          {url}
                        </p>
                      ))}
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#2D3743] space-y-3">
                    <p className="text-xs font-medium text-[#8A96A3]">
                      Custom TURN Relay (optional, for strict corporate firewalls)
                    </p>
                    <input
                      type="text"
                      value={draft.turnUrl}
                      onChange={(e) => setDraft({ ...draft, turnUrl: e.target.value })}
                      placeholder="turn:turn.example.com:3478"
                      className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                    />
                    <div className="grid grid-cols-2 gap-2.5">
                      <input
                        type="text"
                        value={draft.turnUsername}
                        onChange={(e) => setDraft({ ...draft, turnUsername: e.target.value })}
                        placeholder="TURN username"
                        className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                      />
                      <input
                        type="password"
                        value={draft.turnCredential}
                        onChange={(e) => setDraft({ ...draft, turnCredential: e.target.value })}
                        placeholder="TURN password"
                        className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'ai' && (
                <div className="space-y-4">
                  <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-4">
                    <p className="text-sm font-medium text-white">MeetSphere Intelligence</p>
                    <p className="text-xs text-[#8A96A3] mt-1 leading-relaxed">
                      MeetSphere generates structured summaries, decisions, and action items locally
                      from your live captions and meeting chat. Optionally add a Gemini API key
                      below for LLM-powered synthesis.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                      Default Live Caption Translation Language
                    </label>
                    <select
                      value={draft.captionLanguage}
                      onChange={(e) => setDraft({ ...draft, captionLanguage: e.target.value })}
                      className="w-full rounded-xl border border-[#2D3743] px-3 py-2 text-sm text-white bg-[#161B21] focus:border-[#15E8D8] focus:outline-none"
                    >
                      {TRANSLATION_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="flex items-center justify-between rounded-xl border border-[#2D3743] bg-[#161B21]/60 px-4 py-3 cursor-pointer">
                    <div>
                      <p className="text-sm font-medium text-white">
                        Live Mood Detection Consent
                      </p>
                      <p className="text-xs text-[#8A96A3]">
                        Opt in by default to share engagement mood pulses during calls.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={draft.moodConsent}
                      onChange={(e) => setDraft({ ...draft, moodConsent: e.target.checked })}
                      className="h-4 w-4 accent-[#15E8D8]"
                    />
                  </label>

                  <div>
                    <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                      Gemini API Key (optional, stored locally)
                    </label>
                    <input
                      type="password"
                      value={draft.geminiApiKey}
                      onChange={(e) => setDraft({ ...draft, geminiApiKey: e.target.value })}
                      placeholder="AIza..."
                      className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2 text-sm text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 px-6 py-3.5 border-t border-[#2D3743] bg-[#161B21]">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-sm font-medium text-[#8A96A3] hover:bg-[#252E37] hover:text-white"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#15E8D8] text-[#0B1418] text-sm font-semibold hover:bg-[#12CFC0]"
            >
              Save settings
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
