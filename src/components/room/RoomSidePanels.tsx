import React, { useState } from 'react';
import {
  X,
  Copy,
  Check,
  Download,
  Lock,
  Unlock,
  Shield,
  Mic,
  MicOff,
  UserX,
  Send,
  PenTool,
  Grid2X2,
  Sparkles,
  Disc,
  Plus,
  Shuffle,
  Megaphone,
  FileText,
  CheckCircle2,
  ListChecks,
  Pin,
  Globe,
  Loader2,
  BarChart3,
  UserCheck,
  Music,
  Gamepad2,
  Handshake,
  Timer,
  Video,
  VideoOff,
  Share2,
} from 'lucide-react';
import {
  AISummary,
  BreakoutRoom,
  BreakoutState,
  ChatMessage,
  Participant,
  RoomPermissions,
  TranscriptEntry,
  WaitingGuest,
} from '../../types/meetsphere';
import {
  CANONICAL_PUBLIC_URL,
  apiUrl,
  buildMeetingShareUrl,
  getInitials,
  resolveEffectiveShareBase,
  safeJson,
  shareOrCopyInvite,
} from '../../utils/storage';

/* ---------------- Meeting Info Panel ---------------- */
export const MeetingInfoPanel: React.FC<{
  code: string;
  title: string;
  password?: string;
  isHost?: boolean;
  locked: boolean;
  waitingRoomEnabled: boolean;
  serverBaseUrl?: string;
  onUpdatePassword?: (newPassword: string) => void;
  onClose: () => void;
}> = ({
  code,
  title,
  password,
  isHost = false,
  locked,
  waitingRoomEnabled,
  serverBaseUrl,
  onUpdatePassword,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const [shared, setShared] = useState(false);
  const [lanUrls, setLanUrls] = useState<string[]>([]);
  const [publicUrl, setPublicUrl] = useState<string | null>(null);
  const [canonicalUrl, setCanonicalUrl] = useState<string>(CANONICAL_PUBLIC_URL);
  const [namedTunnelConfigured, setNamedTunnelConfigured] = useState<boolean>(false);
  const [tunnelBusy, setTunnelBusy] = useState(false);
  const [tunnelError, setTunnelError] = useState('');
  const [editingPwd, setEditingPwd] = useState(false);
  const [pwdDraft, setPwdDraft] = useState(password || '');

  React.useEffect(() => {
    setPwdDraft(password || '');
  }, [password]);

  React.useEffect(() => {
    fetch(apiUrl('/api/server-info', serverBaseUrl))
      .then((r) => (r.ok ? r.json() : null))
      .then((info) => {
        if (info?.lanUrls) setLanUrls(info.lanUrls);
        if (info?.publicUrl) setPublicUrl(info.publicUrl);
        if (info?.canonicalUrl) setCanonicalUrl(info.canonicalUrl);
        if (typeof info?.namedTunnelConfigured === 'boolean') {
          setNamedTunnelConfigured(info.namedTunnelConfigured);
        }
      })
      .catch(() => {});
  }, [serverBaseUrl]);

  const effectiveBase = resolveEffectiveShareBase({
    namedTunnelConfigured,
    canonicalUrl,
    serverUrl: serverBaseUrl,
    publicUrl,
    lanUrl: lanUrls[0] || null,
  });
  const joinUrl = buildMeetingShareUrl(code, password, effectiveBase);

  const togglePublicTunnel = async () => {
    setTunnelBusy(true);
    setTunnelError('');
    try {
      const endpoint = publicUrl ? '/api/tunnel/stop' : '/api/tunnel/start';
      const resp = await fetch(apiUrl(endpoint, serverBaseUrl), { method: 'POST' });
      const data = await safeJson<{ publicUrl?: string | null; error?: string }>(resp);
      if (!resp.ok) throw new Error(data?.error || 'Failed to update public link.');
      setPublicUrl(data.publicUrl || null);
    } catch (err) {
      setTunnelError(err instanceof Error ? err.message : 'Unable to start public link.');
    } finally {
      setTunnelBusy(false);
    }
  };

  const copyInfo = async () => {
    const lines = [
      title,
      `Join MeetSphere: ${joinUrl}`,
      `Code: ${code}`,
      ...(password ? [`Password: ${password}`] : []),
    ];
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleShare = async () => {
    await shareOrCopyInvite({
      title,
      code,
      password,
      shareUrl: joinUrl,
    });
    setShared(true);
    setTimeout(() => setShared(false), 2000);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold">Meeting details</h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="p-5 space-y-5 overflow-y-auto text-sm">
        <div>
          <p className="text-xs text-[#8A96A3] uppercase tracking-wide font-medium">Title</p>
          <p className="mt-1 font-medium">{title}</p>
        </div>
        <div>
          <p className="text-xs text-[#8A96A3] uppercase tracking-wide font-medium">Joining info</p>
          <p className="mt-1 text-xs font-mono text-[#15E8D8] break-all">{joinUrl}</p>
          <p className="mt-1 text-xs text-[#8A96A3]">
            Meeting code: <span className="font-mono text-white">{code}</span>
          </p>
          <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-[#2D3743] bg-[#161B21] px-3 py-2">
            <div>
              <p className="text-[11px] text-[#8A96A3] uppercase tracking-wide">Meeting password</p>
              {editingPwd ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (pwdDraft.trim() && onUpdatePassword) {
                      onUpdatePassword(pwdDraft.trim());
                    }
                    setEditingPwd(false);
                  }}
                  className="flex items-center gap-1.5 mt-1"
                >
                  <input
                    type="text"
                    value={pwdDraft}
                    onChange={(e) => setPwdDraft(e.target.value)}
                    className="w-28 rounded-lg border border-[#2D3743] bg-[#1E252C] px-2 py-1 text-xs font-mono text-white focus:border-[#15E8D8] focus:outline-none"
                  />
                  <button
                    type="submit"
                    className="px-2 py-1 rounded-lg bg-[#15E8D8] text-[#0B1418] text-[11px] font-semibold"
                  >
                    Save
                  </button>
                </form>
              ) : (
                <p className="text-sm font-mono font-semibold text-[#15E8D8]">
                  {password || 'Protected'}
                </p>
              )}
            </div>
            {isHost && onUpdatePassword && !editingPwd && (
              <button
                type="button"
                onClick={() => setEditingPwd(true)}
                className="text-xs font-medium text-[#15E8D8] hover:underline"
              >
                Change
              </button>
            )}
          </div>
          <p className="mt-2 text-[11px] text-[#8A96A3] leading-relaxed">
            {publicUrl
              ? 'Online link active — guests can join using the link, code, and meeting password.'
              : 'Share the link & password above, or turn on Online Public Link below.'}
          </p>

          {!serverBaseUrl && (
            <div className="mt-2.5">
              <button
                type="button"
                disabled={tunnelBusy}
                onClick={() => void togglePublicTunnel()}
                className={`w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors ${
                  publicUrl
                    ? 'border-[#15E8D8]/40 bg-[#15E8D8]/20 text-[#15E8D8] hover:bg-[#15E8D8]/30'
                    : 'border-[#2D3743] bg-[#161B21] text-[#15E8D8] hover:border-[#15E8D8]'
                }`}
              >
                {tunnelBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Globe className="w-3.5 h-3.5" />
                )}
                {tunnelBusy
                  ? 'Creating Online Link...'
                  : publicUrl
                    ? 'Online Link Active (Click to Stop)'
                    : 'Create Online Public Link (Any Network)'}
              </button>
              {tunnelError && <p className="mt-1.5 text-[11px] text-[#FF8A8E]">{tunnelError}</p>}
            </div>
          )}
          <div className="flex flex-wrap gap-2 mt-3">
            <button
              type="button"
              onClick={() => void handleShare()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#15E8D8] text-[#0B1418] font-semibold text-xs hover:bg-[#12CFC0]"
            >
              <Share2 className="w-3.5 h-3.5" />
              {shared ? 'Shared!' : 'Share invite'}
            </button>
            <button
              type="button"
              onClick={copyInfo}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2D3743] text-xs font-medium hover:bg-[#2D3743]"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#15E8D8]" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy info'}
            </button>
            <a
              href={apiUrl(`/api/meetings/${code}/ics`, serverBaseUrl)}
              download={`meetsphere-${code}.ics`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#2D3743] text-xs font-medium hover:bg-[#2D3743]"
            >
              <Download className="w-3.5 h-3.5" /> .ics invite
            </a>
          </div>
        </div>
        <div className="pt-4 border-t border-[#2D3743] space-y-2">
          <p className="text-xs text-[#8A96A3] uppercase tracking-wide font-medium">Security</p>
          <p className="text-xs text-[#E2E8F0]">
            • Meeting lock: <strong>{locked ? 'Locked' : 'Open'}</strong>
          </p>
          <p className="text-xs text-[#E2E8F0]">
            • Waiting room: <strong>{waitingRoomEnabled ? 'Enabled' : 'Disabled'}</strong>
          </p>
        </div>
      </div>
    </div>
  );
};

/* ---------------- Participants & Host Controls Panel ---------------- */
export const ParticipantsPanel: React.FC<{
  selfSocketId: string;
  isHost: boolean;
  participants: Participant[];
  waitingRoom: WaitingGuest[];
  locked: boolean;
  waitingRoomEnabled: boolean;
  tempChatSeconds: number;
  permissions: RoomPermissions;
  onAdmitWaiting: (socketId: string | 'all') => void;
  onDenyWaiting: (socketId: string) => void;
  onMutePeer: (socketId: string | 'all') => void;
  onUnmutePeer: (socketId: string | 'all', unmuteNow?: boolean) => void;
  onCamControl: (socketId: string | 'all', videoOff: boolean) => void;
  onRemovePeer: (socketId: string) => void;
  onPinPeer: (socketId: string) => void;
  onSendHandshake: (targetSocketId: string) => void;
  onUpdateHostSettings: (patch: {
    locked?: boolean;
    waitingRoomEnabled?: boolean;
    tempChatSeconds?: number;
    permissions?: Partial<RoomPermissions>;
  }) => void;
  onClose: () => void;
}> = ({
  selfSocketId,
  isHost,
  participants,
  waitingRoom,
  locked,
  waitingRoomEnabled,
  tempChatSeconds,
  permissions,
  onAdmitWaiting,
  onDenyWaiting,
  onMutePeer,
  onUnmutePeer,
  onCamControl,
  onRemovePeer,
  onPinPeer,
  onSendHandshake,
  onUpdateHostSettings,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const filtered = participants.filter((p) =>
    p.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold">People ({participants.length})</h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {isHost && waitingRoom.length > 0 && (
          <div className="rounded-xl bg-[#15E8D8]/15 border border-[#15E8D8]/40 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#15E8D8]">
                Waiting room ({waitingRoom.length})
              </span>
              <button
                type="button"
                onClick={() => onAdmitWaiting('all')}
                className="text-xs font-medium text-[#15E8D8] hover:underline"
              >
                Admit all
              </button>
            </div>
            {waitingRoom.map((g) => (
              <div key={g.socketId} className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-medium">{g.name}</span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onDenyWaiting(g.socketId)}
                    className="px-2 py-1 rounded bg-[#2D3743] hover:bg-[#FF5A5F] text-white"
                  >
                    Deny
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdmitWaiting(g.socketId)}
                    className="px-2 py-1 rounded bg-[#15E8D8] hover:bg-[#12CFC0] text-[#0B1418] font-semibold font-medium"
                  >
                    Admit
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search people..."
            className="w-full rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-2 text-xs text-[#E2E8F0] placeholder:text-[#8A96A3] focus:border-[#15E8D8] focus:outline-none"
          />

          {isHost && participants.length > 1 && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => onCamControl('all', false)}
                  className="py-2 px-2.5 rounded-lg bg-[#15E8D8] text-[#0B1418] text-xs font-semibold hover:bg-[#12CFC0] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Video className="w-3.5 h-3.5" /> Switch all cams on
                </button>
                <button
                  type="button"
                  onClick={() => onCamControl('all', true)}
                  className="py-2 px-2.5 rounded-lg border border-[#2D3743] text-xs font-medium text-[#E2E8F0] hover:bg-[#2D3743] inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  <VideoOff className="w-3.5 h-3.5" /> All cams off
                </button>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => onMutePeer('all')}
                  className={`py-2 px-1.5 rounded-lg border text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    !permissions.allowMic
                      ? 'border-[#FF5A5F]/60 bg-[#FF5A5F]/15 text-[#FF8A8E]'
                      : 'border-[#2D3743] text-[#E2E8F0] hover:bg-[#2D3743]'
                  }`}
                >
                  <MicOff className="w-3.5 h-3.5 shrink-0" /> Mute all
                </button>
                <button
                  type="button"
                  onClick={() => onUnmutePeer('all', false)}
                  className={`py-2 px-1.5 rounded-lg border text-[11px] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer ${
                    !permissions.allowMic
                      ? 'border-[#15E8D8]/60 bg-[#15E8D8]/15 text-[#15E8D8] font-semibold hover:bg-[#15E8D8]/25'
                      : 'border-[#2D3743] text-[#E2E8F0] font-medium hover:bg-[#2D3743]'
                  }`}
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" /> Allow
                </button>
                <button
                  type="button"
                  onClick={() => onUnmutePeer('all', true)}
                  className="py-2 px-1.5 rounded-lg bg-[#15E8D8] text-[#0B1418] text-[11px] font-semibold hover:bg-[#12CFC0] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5 shrink-0" /> Unmute all
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-1.5">
          {filtered.map((p) => (
            <div
              key={p.socketId}
              className="flex items-center justify-between gap-2 px-2 py-2 rounded-lg hover:bg-[#2D3743]/50"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span
                  style={{ backgroundColor: p.avatarColor }}
                  className="w-8 h-8 rounded-full text-xs font-semibold text-white flex items-center justify-center shrink-0"
                >
                  {getInitials(p.name)}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">
                    {p.name} {p.socketId === selfSocketId ? '(You)' : ''}
                  </p>
                  <p className="text-[11px] text-[#8A96A3]">
                    {p.isHost ? 'Meeting host' : 'Participant'}
                    {p.handRaised ? ' • Hand raised' : ''}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {p.muted && (
                  <span className="inline-flex items-center gap-0.5 mr-1 text-[#8A96A3]">
                    <MicOff className="w-3.5 h-3.5" />
                    {p.micLocked && <Lock className="w-3 h-3 text-[#FF8A8E]" />}
                  </span>
                )}
                {p.socketId !== selfSocketId && (
                  <button
                    type="button"
                    onClick={() => onSendHandshake(p.socketId)}
                    title="Send virtual handshake"
                    className="p-1.5 rounded-full hover:bg-[#2D3743] text-[#8A96A3] hover:text-[#15E8D8]"
                  >
                    <Handshake className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onPinPeer(p.socketId)}
                  title="Pin to stage"
                  className="p-1.5 rounded-full hover:bg-[#2D3743] text-[#8A96A3] hover:text-white"
                >
                  <Pin className="w-3.5 h-3.5" />
                </button>
                {isHost && p.socketId !== selfSocketId && (
                  <>
                    <button
                      type="button"
                      onClick={() => onCamControl(p.socketId, !p.videoOff)}
                      title={p.videoOff ? 'Turn camera on' : 'Turn camera off'}
                      className={`p-1.5 rounded-full hover:bg-[#2D3743] ${
                        p.videoOff ? 'text-[#8A96A3] hover:text-[#15E8D8]' : 'text-[#15E8D8]'
                      }`}
                    >
                      {p.videoOff ? (
                        <VideoOff className="w-3.5 h-3.5" />
                      ) : (
                        <Video className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {p.muted ? (
                      <button
                        type="button"
                        onClick={() => onUnmutePeer(p.socketId)}
                        title="Allow & unmute participant"
                        className="p-1.5 rounded-full hover:bg-[#2D3743] text-[#FF8A8E] hover:text-[#15E8D8]"
                      >
                        <Mic className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onMutePeer(p.socketId)}
                        title="Mute & lock participant mic"
                        className="p-1.5 rounded-full hover:bg-[#2D3743] text-[#8A96A3] hover:text-white"
                      >
                        <MicOff className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onRemovePeer(p.socketId)}
                      title="Remove from meeting"
                      className="p-1.5 rounded-full hover:bg-[#FF5A5F]/25 text-[#8A96A3] hover:text-[#FF8A8E]"
                    >
                      <UserX className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>

        {isHost && (
          <div className="pt-4 border-t border-[#2D3743] space-y-3">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#8A96A3]">
              <Shield className="w-3.5 h-3.5 text-[#15E8D8]" /> Host controls
            </p>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span className="inline-flex items-center gap-2">
                {locked ? <Lock className="w-3.5 h-3.5 text-[#FF8A8E]" /> : <Unlock className="w-3.5 h-3.5" />}
                Lock meeting
              </span>
              <input
                type="checkbox"
                checked={locked}
                onChange={(e) => onUpdateHostSettings({ locked: e.target.checked })}
                className="accent-[#15E8D8]"
              />
            </label>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span>Enable waiting room</span>
              <input
                type="checkbox"
                checked={waitingRoomEnabled}
                onChange={(e) =>
                  onUpdateHostSettings({ waitingRoomEnabled: e.target.checked })
                }
                className="accent-[#15E8D8]"
              />
            </label>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span>Allow participants to unmute</span>
              <input
                type="checkbox"
                checked={permissions.allowMic}
                onChange={(e) =>
                  onUpdateHostSettings({
                    permissions: { allowMic: e.target.checked },
                  })
                }
                className="accent-[#15E8D8]"
              />
            </label>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span>Allow participants to share screen</span>
              <input
                type="checkbox"
                checked={permissions.allowScreenShare}
                onChange={(e) =>
                  onUpdateHostSettings({
                    permissions: { allowScreenShare: e.target.checked },
                  })
                }
                className="accent-[#15E8D8]"
              />
            </label>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span>Allow chat messages</span>
              <input
                type="checkbox"
                checked={permissions.allowChat}
                onChange={(e) =>
                  onUpdateHostSettings({
                    permissions: { allowChat: e.target.checked },
                  })
                }
                className="accent-[#15E8D8]"
              />
            </label>

            <label className="flex items-center justify-between text-xs cursor-pointer">
              <span>Allow whiteboard editing</span>
              <input
                type="checkbox"
                checked={permissions.allowWhiteboard}
                onChange={(e) =>
                  onUpdateHostSettings({
                    permissions: { allowWhiteboard: e.target.checked },
                  })
                }
                className="accent-[#15E8D8]"
              />
            </label>

            <div className="pt-2 space-y-1">
              <label className="block text-[11px] text-[#8A96A3]">
                Temporary chat auto-delete
              </label>
              <select
                value={tempChatSeconds}
                onChange={(e) =>
                  onUpdateHostSettings({ tempChatSeconds: Number(e.target.value) })
                }
                className="w-full rounded-lg bg-[#161B21] border border-[#2D3743] px-2.5 py-1.5 text-xs"
              >
                <option value={0}>Off (keep messages)</option>
                <option value={60}>Delete after 1 minute</option>
                <option value={300}>Delete after 5 minutes</option>
                <option value={900}>Delete after 15 minutes</option>
              </select>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- Chat Panel ---------------- */
export const ChatPanel: React.FC<{
  messages: ChatMessage[];
  canChat: boolean;
  tempChatSeconds?: number;
  onSendMessage: (text: string) => void;
  onClose: () => void;
}> = ({ messages, canChat, tempChatSeconds = 0, onSendMessage, onClose }) => {
  const [draft, setDraft] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.trim() || !canChat) return;
    onSendMessage(draft.trim());
    setDraft('');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold">In-call messages</h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>

      {tempChatSeconds > 0 && (
        <div className="px-4 py-2 bg-[#15E8D8]/15 border-b border-[#2D3743] text-[11px] text-[#15E8D8] flex items-center gap-1.5">
          <Timer className="w-3.5 h-3.5" />
          Temporary chat enabled: messages delete after {Math.round(tempChatSeconds / 60)} min.
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {messages.length === 0 ? (
          <div className="text-center py-10 px-4 text-xs text-[#8A96A3]">
            Messages can only be seen by people in the call and are included in AI meeting
            summaries.
          </div>
        ) : (
          messages.map((m) => (
            <div key={m.id} className="space-y-1">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-semibold text-[#E2E8F0]">{m.senderName}</span>
                <span className="text-[10px] text-[#8A96A3]">
                  {new Date(m.timestamp).toLocaleTimeString([], {
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </div>
              <p className="text-sm text-[#E2E8F0] bg-[#2D3743]/60 rounded-lg px-3 py-2 break-words">
                {m.text}
              </p>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="p-3 border-t border-[#2D3743]">
        <div className="flex items-center gap-2 rounded-full bg-[#161B21] border border-[#2D3743] px-3.5 py-2">
          <input
            type="text"
            value={draft}
            disabled={!canChat}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={canChat ? 'Send a message to everyone' : 'Chat disabled by host'}
            className="flex-1 bg-transparent text-xs text-[#E2E8F0] placeholder:text-[#8A96A3] focus:outline-none disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!canChat || !draft.trim()}
            aria-label="Send message"
            className="text-[#15E8D8] disabled:text-[#5F6368] hover:text-white"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

/* ---------------- Activities Launcher Panel ---------------- */
export const ActivitiesPanel: React.FC<{
  whiteboardOpen: boolean;
  recordingActive: boolean;
  onOpenWhiteboard: () => void;
  onOpenBreakout: () => void;
  onOpenAISummary: () => void;
  onOpenPolls: () => void;
  onOpenAttendance: () => void;
  onOpenFocus: () => void;
  onOpenGames: () => void;
  onToggleRecording: () => void;
  onClose: () => void;
}> = ({
  whiteboardOpen,
  recordingActive,
  onOpenWhiteboard,
  onOpenBreakout,
  onOpenAISummary,
  onOpenPolls,
  onOpenAttendance,
  onOpenFocus,
  onOpenGames,
  onToggleRecording,
  onClose,
}) => (
  <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
    <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
      <h2 className="text-base font-semibold">Activities</h2>
      <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
        <X className="w-4 h-4" />
      </button>
    </div>

    <div className="p-4 space-y-2.5 overflow-y-auto flex-1">
      <button
        type="button"
        onClick={onOpenAISummary}
        className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-left transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-[#8430CE]/25 text-[#D7AEFB] flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">MeetSphere AI Hub</p>
          <p className="text-xs text-[#8A96A3]">Summary, Assistant, Auto Notes, Tasks & Translate</p>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenPolls}
        className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-left transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-[#15E8D8]/20 text-[#15E8D8] flex items-center justify-center shrink-0">
          <BarChart3 className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">Polls & Quizzes</p>
          <p className="text-xs text-[#8A96A3]">Instant live voting & interactive quizzes</p>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenWhiteboard}
        className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-left transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-[#15E8D8]/20 text-[#15E8D8] flex items-center justify-center shrink-0">
          <PenTool className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">
            Whiteboard {whiteboardOpen ? '(Open)' : ''}
          </p>
          <p className="text-xs text-[#8A96A3]">Collaboratively sketch & annotate in real time</p>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenBreakout}
        className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-left transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-[#15E8D8]/20 text-[#15E8D8] flex items-center justify-center shrink-0">
          <Grid2X2 className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">Breakout rooms</p>
          <p className="text-xs text-[#8A96A3]">Split participants into focused sub-groups</p>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenFocus}
        className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-left transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-[#E37400]/20 text-[#FDD663] flex items-center justify-center shrink-0">
          <Music className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">Time Tracker, Music, Mood & Sign</p>
          <p className="text-xs text-[#8A96A3]">Agenda timers, ambient audio, mood & accessibility</p>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenAttendance}
        className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-left transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-[#007B83]/25 text-[#78D9EC] flex items-center justify-center shrink-0">
          <UserCheck className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">Smart Attendance</p>
          <p className="text-xs text-[#8A96A3]">Track join/leave history & export CSV</p>
        </div>
      </button>

      <button
        type="button"
        onClick={onOpenGames}
        className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#15E8D8] text-left transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-[#15E8D8]/20 text-[#15E8D8] flex items-center justify-center shrink-0">
          <Gamepad2 className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">Break Games</p>
          <p className="text-xs text-[#8A96A3]">Tic-Tac-Toe & multiplayer Team Trivia</p>
        </div>
      </button>

      <button
        type="button"
        onClick={onToggleRecording}
        className="w-full flex items-center gap-3.5 p-3 rounded-xl bg-[#161B21] border border-[#2D3743] hover:border-[#FF8A8E] text-left transition-colors"
      >
        <div className="w-9 h-9 rounded-lg bg-[#FF5A5F]/20 text-[#FF8A8E] flex items-center justify-center shrink-0">
          <Disc className="w-4 h-4" />
        </div>
        <div>
          <p className="text-sm font-medium">
            {recordingActive ? 'Stop recording' : 'Record meeting'}
          </p>
          <p className="text-xs text-[#8A96A3]">Save video & audio locally to history (.webm)</p>
        </div>
      </button>
    </div>
  </div>
);

/* ---------------- Breakout Rooms Panel ---------------- */
export const BreakoutPanel: React.FC<{
  isHost: boolean;
  selfSocketId: string;
  participants: Participant[];
  breakout: BreakoutState;
  onOpenRooms: (rooms: BreakoutRoom[], durationMinutes: number) => void;
  onMoveParticipant: (targetSocketId: string, breakoutRoomId: string | null) => void;
  onBroadcast: (msg: string) => void;
  onCloseRooms: () => void;
  onClose: () => void;
}> = ({
  isHost,
  selfSocketId,
  participants,
  breakout,
  onOpenRooms,
  onMoveParticipant,
  onBroadcast,
  onCloseRooms,
  onClose,
}) => {
  const [roomCount, setRoomCount] = useState(2);
  const [durationMins, setDurationMins] = useState(10);
  const [draftRooms, setDraftRooms] = useState<BreakoutRoom[]>(() => [
    { id: 'br-1', name: 'Breakout 1', participantSocketIds: [] },
    { id: 'br-2', name: 'Breakout 2', participantSocketIds: [] },
  ]);
  const [announcement, setAnnouncement] = useState('');

  const handleRoomCountChange = (count: number) => {
    setRoomCount(count);
    const next: BreakoutRoom[] = Array.from({ length: count }, (_, idx) => ({
      id: `br-${idx + 1}`,
      name: `Breakout ${idx + 1}`,
      participantSocketIds: draftRooms[idx]?.participantSocketIds || [],
    }));
    setDraftRooms(next);
  };

  const shuffleAssign = () => {
    const shuffled = [...participants].sort(() => Math.random() - 0.5);
    const next = draftRooms.map((r) => ({ ...r, participantSocketIds: [] as string[] }));
    shuffled.forEach((p, idx) => {
      next[idx % next.length].participantSocketIds.push(p.socketId);
    });
    setDraftRooms(next);
  };

  const activeRooms = breakout.active ? breakout.rooms : draftRooms;
  const self = participants.find((p) => p.socketId === selfSocketId);

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold">Breakout rooms</h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {breakout.active ? (
          <>
            <div className="rounded-xl bg-[#15E8D8]/20 border border-[#15E8D8]/30 p-3 text-xs">
              <p className="font-semibold text-[#15E8D8]">Breakout rooms are open</p>
              <p className="text-[#E2E8F0] mt-1">
                Current location:{' '}
                <strong>
                  {self?.breakoutRoomId
                    ? breakout.rooms.find((r) => r.id === self.breakoutRoomId)?.name || 'Room'
                    : 'Main room'}
                </strong>
              </p>
            </div>

            {self?.breakoutRoomId && (
              <button
                type="button"
                onClick={() => onMoveParticipant(selfSocketId, null)}
                className="w-full py-2 rounded-lg border border-[#2D3743] text-xs font-medium hover:bg-[#2D3743]"
              >
                Return to main room
              </button>
            )}

            <div className="space-y-2.5">
              {activeRooms.map((room) => {
                const members = participants.filter((p) => p.breakoutRoomId === room.id);
                return (
                  <div
                    key={room.id}
                    className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{room.name}</span>
                      {self?.breakoutRoomId !== room.id && (
                        <button
                          type="button"
                          onClick={() => onMoveParticipant(selfSocketId, room.id)}
                          className="text-xs font-medium text-[#15E8D8] hover:underline"
                        >
                          Join
                        </button>
                      )}
                    </div>
                    {members.length === 0 ? (
                      <p className="text-[11px] text-[#8A96A3]">No participants in this room</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {members.map((m) => (
                          <span
                            key={m.socketId}
                            className="px-2 py-0.5 rounded bg-[#2D3743] text-[11px]"
                          >
                            {m.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {isHost && (
              <div className="pt-3 border-t border-[#2D3743] space-y-2.5">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={announcement}
                    onChange={(e) => setAnnouncement(e.target.value)}
                    placeholder="Broadcast message to all rooms..."
                    className="flex-1 rounded-lg bg-[#161B21] border border-[#2D3743] px-3 py-1.5 text-xs focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (announcement.trim()) {
                        onBroadcast(announcement.trim());
                        setAnnouncement('');
                      }
                    }}
                    className="p-2 rounded-lg bg-[#15E8D8] text-[#0B1418] font-semibold"
                    title="Broadcast"
                  >
                    <Megaphone className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onCloseRooms}
                  className="w-full py-2 rounded-lg bg-[#FF5A5F] hover:bg-[#EB484E] text-white text-xs font-medium"
                >
                  Close all breakout rooms
                </button>
              </div>
            )}
          </>
        ) : isHost ? (
          <>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-[#8A96A3] mb-1">Rooms</label>
                <select
                  value={roomCount}
                  onChange={(e) => handleRoomCountChange(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#161B21] border border-[#2D3743] px-2.5 py-2 text-xs"
                >
                  {[2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} rooms
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-[#8A96A3] mb-1">Timer (mins)</label>
                <select
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#161B21] border border-[#2D3743] px-2.5 py-2 text-xs"
                >
                  {[5, 10, 15, 20, 30].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <button
              type="button"
              onClick={shuffleAssign}
              className="w-full py-2 rounded-lg border border-[#2D3743] text-xs font-medium hover:bg-[#2D3743] inline-flex items-center justify-center gap-1.5"
            >
              <Shuffle className="w-3.5 h-3.5" /> Auto-assign participants
            </button>

            <div className="space-y-2">
              {draftRooms.map((room, rIdx) => (
                <div
                  key={room.id}
                  className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold">{room.name}</span>
                    <span className="text-[11px] text-[#8A96A3]">
                      {room.participantSocketIds.length} assigned
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {participants.map((p) => {
                      const assignedHere = room.participantSocketIds.includes(p.socketId);
                      return (
                        <button
                          key={p.socketId}
                          type="button"
                          onClick={() => {
                            setDraftRooms((prev) =>
                              prev.map((r, idx) => ({
                                ...r,
                                participantSocketIds:
                                  idx === rIdx
                                    ? assignedHere
                                      ? r.participantSocketIds.filter((id) => id !== p.socketId)
                                      : [...r.participantSocketIds, p.socketId]
                                    : r.participantSocketIds.filter((id) => id !== p.socketId),
                              }))
                            );
                          }}
                          className={`px-2 py-0.5 rounded text-[11px] transition-colors ${
                            assignedHere
                              ? 'bg-[#15E8D8] text-[#0B1418] font-semibold'
                              : 'bg-[#2D3743]/60 text-[#8A96A3] hover:text-white'
                          }`}
                        >
                          {assignedHere ? '✓ ' : '+ '}
                          {p.name.split(' ')[0]}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onOpenRooms(draftRooms, durationMins)}
              className="w-full py-2.5 rounded-lg bg-[#15E8D8] hover:bg-[#12CFC0] text-[#0B1418] font-semibold text-xs font-medium inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Open breakout rooms
            </button>
          </>
        ) : (
          <div className="text-center py-10 px-4 text-xs text-[#8A96A3]">
            Breakout rooms have not been opened by the host yet.
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------------- AI Summary & Live Transcript Panel ---------------- */
export const AISummaryPanel: React.FC<{
  transcript: TranscriptEntry[];
  summary: AISummary | null;
  generating: boolean;
  captionsOn: boolean;
  onToggleCaptions: () => void;
  onGenerateSummary: () => void;
  onClose: () => void;
}> = ({
  transcript,
  summary,
  generating,
  captionsOn,
  onToggleCaptions,
  onGenerateSummary,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);

  const copyMarkdown = async () => {
    if (!summary) return;
    const text = [
      '## AI Meeting Summary',
      summary.overview,
      '',
      '### Decisions',
      ...summary.decisions.map((d) => `- ${d}`),
      '',
      '### Action Items',
      ...summary.actionItems.map((a) => `- ${a}`),
    ].join('\n');
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 text-[#E2E8F0]">
      <div className="px-5 py-4 border-b border-[#2D3743] flex items-center justify-between">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#15E8D8]" />
          AI Summary & Transcript
        </h2>
        <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-[#2D3743]">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onGenerateSummary}
            disabled={generating}
            className="flex-1 py-2 px-3 rounded-lg bg-[#15E8D8] hover:bg-[#12CFC0] disabled:opacity-60 text-[#0B1418] font-semibold text-xs font-medium inline-flex items-center justify-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {generating ? 'Synthesizing...' : summary ? 'Refresh AI Summary' : 'Generate AI Summary'}
          </button>
          <button
            type="button"
            onClick={onToggleCaptions}
            className={`px-3 py-2 rounded-lg text-xs font-medium border ${
              captionsOn
                ? 'bg-[#15E8D8]/20 border-[#15E8D8] text-[#15E8D8]'
                : 'border-[#2D3743] text-[#E2E8F0] hover:bg-[#2D3743]'
            }`}
          >
            {captionsOn ? 'CC On' : 'CC Off'}
          </button>
        </div>

        {summary && (
          <div className="rounded-xl bg-[#161B21] border border-[#2D3743] p-3.5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-[#15E8D8]">{summary.engine}</span>
              <button
                type="button"
                onClick={copyMarkdown}
                className="inline-flex items-center gap-1 text-[11px] text-[#8A96A3] hover:text-white"
              >
                {copied ? <Check className="w-3 h-3 text-[#15E8D8]" /> : <Copy className="w-3 h-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-[#E2E8F0] leading-relaxed">{summary.overview}</p>

            {summary.decisions.length > 0 && (
              <div>
                <p className="flex items-center gap-1 text-[11px] font-semibold text-[#15E8D8] mb-1">
                  <CheckCircle2 className="w-3 h-3" /> Decisions
                </p>
                <ul className="space-y-1 text-[#E2E8F0]/90">
                  {summary.decisions.map((d, i) => (
                    <li key={i}>• {d}</li>
                  ))}
                </ul>
              </div>
            )}

            {summary.actionItems.length > 0 && (
              <div>
                <p className="flex items-center gap-1 text-[11px] font-semibold text-[#15E8D8] mb-1">
                  <ListChecks className="w-3 h-3" /> Action Items
                </p>
                <ul className="space-y-1 text-[#E2E8F0]/90">
                  {summary.actionItems.map((a, i) => (
                    <li key={i}>• {a}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}

        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-[#8A96A3]">
            <FileText className="w-3.5 h-3.5" /> Live Transcript ({transcript.length})
          </p>
          {transcript.length === 0 ? (
            <p className="text-xs text-[#8A96A3] leading-relaxed">
              Turn on Captions (CC) to automatically transcribe speech in real time.
            </p>
          ) : (
            <div className="space-y-2">
              {transcript.map((t) => (
                <div key={t.id} className="rounded-lg bg-[#161B21] px-3 py-2 text-xs">
                  <div className="flex items-center justify-between text-[#8A96A3] mb-0.5">
                    <span className="font-medium text-[#E2E8F0]">{t.speakerName}</span>
                    <span>
                      {new Date(t.timestamp).toLocaleTimeString([], {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="text-[#E2E8F0]/90">{t.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
