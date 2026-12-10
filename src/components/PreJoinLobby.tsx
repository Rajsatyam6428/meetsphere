import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  Sparkles,
  Volume2,
  ArrowLeft,
  Loader2,
  ShieldAlert,
  Users,
  Wand2,
  SwitchCamera,
  FlipHorizontal2,
  Lock,
} from 'lucide-react';
import { io, Socket } from 'socket.io-client';
import { MeetSphereLogo } from './MeetSphereLogo';
import { UserProfile, VirtualBackgroundMode } from '../types/meetsphere';
import { AudioNoiseProcessor, VirtualBackgroundProcessor } from '../utils/mediaProcessor';
import { CameraFacingMode, switchCameraTrack } from '../utils/cameraSwitch';
import { getInitials, getSocketBaseUrl } from '../utils/storage';

interface PreJoinLobbyProps {
  code: string;
  initialTitle?: string;
  initialPassword?: string;
  serverOrigin?: string;
  profile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  onBack: () => void;
  onAdmitted: (setup: {
    socket: Socket;
    roomState: any;
    rawStream: MediaStream | null;
    muted: boolean;
    videoOff: boolean;
    noiseSuppression: boolean;
    virtualBackground: VirtualBackgroundMode;
    facingMode: CameraFacingMode;
    mirrorLocal: boolean;
    serverOrigin?: string;
  }) => void;
}

const BG_OPTIONS: { id: VirtualBackgroundMode; label: string }[] = [
  { id: 'none', label: 'Off' },
  { id: 'blur-light', label: 'Slight blur' },
  { id: 'blur-strong', label: 'Strong blur' },
  { id: 'studio-light', label: 'Studio' },
  { id: 'minimal-office', label: 'Office' },
  { id: 'deep-horizon', label: 'Horizon' },
];

export const PreJoinLobby: React.FC<PreJoinLobbyProps> = ({
  code,
  initialTitle,
  initialPassword,
  serverOrigin,
  profile,
  onUpdateProfile,
  onBack,
  onAdmitted,
}) => {
  const [muted, setMuted] = useState(false);
  const [videoOff, setVideoOff] = useState(false);
  const [noiseSuppression, setNoiseSuppression] = useState(profile.noiseSuppression);
  const [virtualBg, setVirtualBg] = useState<VirtualBackgroundMode>(profile.virtualBackground);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>('user');
  const [mirrorLocal, setMirrorLocal] = useState<boolean>(true);
  const [displayName, setDisplayName] = useState(profile.name);
  const [meetingPassword, setMeetingPassword] = useState(initialPassword || '');

  const [rawStream, setRawStream] = useState<MediaStream | null>(null);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [mediaWarning, setMediaWarning] = useState('');
  const [audioLevel, setAudioLevel] = useState(0);

  const [roomInfo, setRoomInfo] = useState<{
    title: string;
    participantCount: number;
    locked: boolean;
    requiresPassword: boolean;
    waitingRoomEnabled: boolean;
    participantsPreview: { name: string; avatarColor: string }[];
  }>({
    title: initialTitle || `MeetSphere (${code})`,
    participantCount: 0,
    locked: false,
    requiresPassword: true,
    waitingRoomEnabled: false,
    participantsPreview: [],
  });

  const [joiningStatus, setJoiningStatus] = useState<'idle' | 'joining' | 'waiting' | 'rejected'>('idle');
  const [rejectionReason, setRejectionReason] = useState('');
  const [connectionState, setConnectionState] = useState<'connecting' | 'connected' | 'error'>('connecting');
  const [connectionError, setConnectionError] = useState('');
  const [showBgPicker, setShowBgPicker] = useState(false);

  const videoRef = useRef<HTMLVideoElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const audioProcRef = useRef<AudioNoiseProcessor | null>(null);
  const bgProcRef = useRef<VirtualBackgroundProcessor | null>(null);
  const handedOffRef = useRef(false);

  // Initialize local camera/mic preview
  useEffect(() => {
    let active = true;
    let acquired: MediaStream | null = null;

    const initMedia = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: profile.preferredMicId
            ? { deviceId: { exact: profile.preferredMicId }, noiseSuppression: true, echoCancellation: true }
            : { noiseSuppression: true, echoCancellation: true },
          video: profile.preferredCamId
            ? {
                deviceId: { exact: profile.preferredCamId },
                width: { ideal: 960, max: 1280 },
                height: { ideal: 540, max: 720 },
                frameRate: { ideal: 24, max: 30 },
              }
            : {
                width: { ideal: 960, max: 1280 },
                height: { ideal: 540, max: 720 },
                frameRate: { ideal: 24, max: 30 },
              },
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        acquired = stream;
        setRawStream(stream);
        setMediaWarning('');
      } catch {
        // Fallback: try audio-only if camera fails
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
          if (!active) {
            audioOnly.getTracks().forEach((t) => t.stop());
            return;
          }
          acquired = audioOnly;
          setRawStream(audioOnly);
          setVideoOff(true);
          setMediaWarning('Camera unavailable. Joining with microphone only.');
        } catch {
          if (active) {
            setVideoOff(true);
            setMuted(true);
            setMediaWarning(
              'Camera and microphone permissions were not granted. You can still join to listen, chat, and view screens.'
            );
          }
        }
      }
    };

    void initMedia();

    return () => {
      active = false;
      if (!handedOffRef.current && acquired) {
        acquired.getTracks().forEach((t) => t.stop());
      }
    };
  }, [profile.preferredCamId, profile.preferredMicId]);

  // Apply audio level metering & virtual background preview
  useEffect(() => {
    if (!rawStream) return;

    const audioProc = new AudioNoiseProcessor();
    audioProc.init(rawStream, noiseSuppression);
    audioProcRef.current = audioProc;

    const meterTimer = window.setInterval(() => {
      if (!muted) {
        setAudioLevel(audioProc.getAudioLevel());
      } else {
        setAudioLevel(0);
      }
    }, 100);

    let bgProc: VirtualBackgroundProcessor | null = null;
    if (!videoOff && rawStream.getVideoTracks().length > 0) {
      if (virtualBg === 'none') {
        setPreviewStream(new MediaStream(rawStream.getVideoTracks()));
      } else {
        bgProc = new VirtualBackgroundProcessor();
        const processedTrack = bgProc.start(rawStream, virtualBg);
        bgProcRef.current = bgProc;
        if (processedTrack) {
          setPreviewStream(new MediaStream([processedTrack]));
        }
      }
    } else {
      setPreviewStream(null);
    }

    return () => {
      clearInterval(meterTimer);
      audioProc.dispose();
      bgProc?.stop();
    };
  }, [rawStream, videoOff, virtualBg, noiseSuppression, muted]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = previewStream;
    }
  }, [previewStream]);

  // Connect socket & check room state
  useEffect(() => {
    const targetServer = serverOrigin || profile.serverUrl;
    const socketBase = getSocketBaseUrl(targetServer);
    setConnectionState('connecting');
    setConnectionError('');

    const socket = io(socketBase, {
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      timeout: 8000,
    });
    socketRef.current = socket;

    const connectTimer = window.setTimeout(() => {
      if (!socket.connected) {
        setConnectionState('error');
        setConnectionError(
          `Cannot reach MeetSphere server${
            targetServer ? ` (${targetServer})` : ''
          }. If joining from another network, ask the host to click "Go Online (Public Link)" and share that https:// link.`
        );
      }
    }, 8500);

    socket.on('connect', () => {
      clearTimeout(connectTimer);
      setConnectionState('connected');
      setConnectionError('');
      socket.emit('check-room', { code }, (info: any) => {
        if (info) {
          setRoomInfo({
            title: info.title || initialTitle || `MeetSphere (${code})`,
            participantCount: info.participantCount || 0,
            locked: Boolean(info.locked),
            requiresPassword: info.requiresPassword !== false,
            waitingRoomEnabled: Boolean(info.waitingRoomEnabled),
            participantsPreview: info.participantsPreview || [],
          });
        }
      });
    });

    socket.on('connect_error', () => {
      setConnectionState('error');
      setConnectionError(
        `Cannot reach MeetSphere server${
          targetServer ? ` (${targetServer})` : ''
        }. Check that both PCs are on the same Wi-Fi (with port 3001 allowed) or use the host's Online Public Link (https://...).`
      );
    });

    socket.on('waiting-for-host', () => {
      setJoiningStatus('waiting');
    });

    socket.on('join-rejected', ({ reason }: { reason: string }) => {
      setJoiningStatus('rejected');
      setRejectionReason(reason || 'Unable to join meeting.');
    });

    socket.on('room-joined', (roomState: any) => {
      handedOffRef.current = true;
      bgProcRef.current?.stop();
      audioProcRef.current?.dispose();
      onAdmitted({
        socket,
        roomState,
        rawStream,
        muted,
        videoOff,
        noiseSuppression,
        virtualBackground: virtualBg,
        facingMode,
        mirrorLocal,
        serverOrigin,
      });
    });

    return () => {
      clearTimeout(connectTimer);
      if (!handedOffRef.current) {
        socket.disconnect();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, serverOrigin]);

  // Keep latest mutable refs for room-joined callback
  const latestStateRef = useRef({
    rawStream,
    muted,
    videoOff,
    noiseSuppression,
    virtualBg,
    facingMode,
    mirrorLocal,
  });
  latestStateRef.current = {
    rawStream,
    muted,
    videoOff,
    noiseSuppression,
    virtualBg,
    facingMode,
    mirrorLocal,
  };

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.off('room-joined');
    socket.on('room-joined', (roomState: any) => {
      handedOffRef.current = true;
      bgProcRef.current?.stop();
      audioProcRef.current?.dispose();
      onAdmitted({
        socket,
        roomState,
        rawStream: latestStateRef.current.rawStream,
        muted: latestStateRef.current.muted,
        videoOff: latestStateRef.current.videoOff,
        noiseSuppression: latestStateRef.current.noiseSuppression,
        virtualBackground: latestStateRef.current.virtualBg,
        facingMode: latestStateRef.current.facingMode,
        mirrorLocal: latestStateRef.current.mirrorLocal,
        serverOrigin,
      });
    });
  }, [onAdmitted, serverOrigin]);

  const handleSwitchCamera = async () => {
    try {
      const res = await switchCameraTrack(rawStream, facingMode);
      setRawStream(new MediaStream(res.stream.getTracks()));
      setFacingMode(res.nextFacing);
      if (res.switchedHardware) {
        setMirrorLocal(res.nextFacing === 'user');
        setVideoOff(false);
        setMediaWarning('');
      } else {
        setMediaWarning('Only one camera detected on this device. Use "Mirror camera" to reverse view.');
      }
    } catch {
      setMediaWarning('Unable to switch camera.');
    }
  };

  const handleJoinClick = () => {
    const socket = socketRef.current;
    if (!socket) return;
    const cleanName = displayName.trim() || profile.name;
    if (cleanName !== profile.name || noiseSuppression !== profile.noiseSuppression || virtualBg !== profile.virtualBackground) {
      onUpdateProfile({
        ...profile,
        name: cleanName,
        noiseSuppression,
        virtualBackground: virtualBg,
      });
    }
    setJoiningStatus('joining');
    setRejectionReason('');
    socket.emit('join-room', {
      code,
      password: meetingPassword.trim(),
      user: {
        userId: profile.userId,
        name: cleanName,
        avatarColor: profile.avatarColor,
        muted,
        videoOff,
      },
    });
  };

  return (
    <div className="min-h-[100dvh] bg-[#161B21] text-white flex flex-col animate-stage-enter">
      <header className="px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 border-b border-[#2D3743] bg-[#161B21]">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to dashboard"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#8A96A3] hover:text-white px-2.5 py-1.5 rounded-xl hover:bg-[#1E252C]"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Dashboard</span>
          </button>
          <div className="hidden sm:block h-5 w-px bg-[#2D3743]" />
          <MeetSphereLogo size="sm" />
        </div>
        <span className="text-[11px] sm:text-xs font-mono text-[#15E8D8] bg-[#1E252C] border border-[#2D3743] px-3 py-1 rounded-full shrink-0">
          {code}
        </span>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 sm:py-8 flex items-center">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 w-full items-center">
          {/* Video Preview Stage */}
          <div className="lg:col-span-7 space-y-3">
            <div className="relative aspect-video w-full rounded-2xl bg-[#1E252C] overflow-hidden shadow-2xl border border-[#2D3743]">
              {!videoOff && previewStream ? (
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  className={`w-full h-full object-cover ${mirrorLocal ? '-scale-x-100' : ''}`}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-3">
                  <div
                    style={{ backgroundColor: profile.avatarColor }}
                    className="w-24 h-24 rounded-full flex items-center justify-center text-white text-3xl font-semibold ring-2 ring-white/10"
                  >
                    {getInitials(displayName)}
                  </div>
                  <p className="text-sm text-[#8A96A3]">Camera is off</p>
                </div>
              )}

              {/* Audio Level Bar */}
              {!muted && (
                <div className="absolute top-3 left-3 sm:top-auto sm:bottom-4 sm:left-4 flex items-center gap-2 bg-[#161B21]/75 backdrop-blur-sm border border-white/10 px-2.5 py-1.5 rounded-xl">
                  <Volume2 className="w-3.5 h-3.5 text-[#15E8D8]" />
                  <div className="w-14 sm:w-16 h-1.5 bg-white/15 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#15E8D8] transition-all duration-75"
                      style={{ width: `${Math.min(100, Math.round(audioLevel * 320))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Preview Controls */}
              <div className="absolute bottom-3 sm:bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMuted((m) => !m)}
                  aria-label={muted ? 'Turn on microphone' : 'Turn off microphone'}
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center active:scale-95 transition-all border ${
                    muted
                      ? 'bg-[#FF5A5F] border-[#FF5A5F] text-white'
                      : 'bg-[#161B21]/85 border-white/15 text-white hover:bg-[#252E37]'
                  }`}
                >
                  {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
                </button>
                <button
                  type="button"
                  onClick={() => setVideoOff((v) => !v)}
                  aria-label={videoOff ? 'Turn on camera' : 'Turn off camera'}
                  className={`w-11 h-11 sm:w-12 sm:h-12 rounded-2xl flex items-center justify-center active:scale-95 transition-all border ${
                    videoOff
                      ? 'bg-[#FF5A5F] border-[#FF5A5F] text-white'
                      : 'bg-[#161B21]/85 border-white/15 text-white hover:bg-[#252E37]'
                  }`}
                >
                  {videoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
                </button>
              </div>

              <div className="absolute top-3 right-3 sm:top-auto sm:bottom-4 sm:right-4 flex items-center gap-2">
                {!videoOff && (
                  <button
                    type="button"
                    onClick={() => void handleSwitchCamera()}
                    title="Flip / Switch camera"
                    aria-label="Flip / Switch camera"
                    className="p-2 rounded-xl bg-[#161B21]/85 border border-white/15 text-white hover:bg-[#252E37] transition-colors"
                  >
                    <SwitchCamera className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowBgPicker((s) => !s)}
                  title="Virtual background & effects"
                  className={`px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors ${
                    virtualBg !== 'none'
                      ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418]'
                      : 'bg-[#161B21]/85 border-white/15 text-white hover:bg-[#252E37]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline sm:inline">Backgrounds</span>
                </button>
              </div>
            </div>

            {showBgPicker && (
              <div className="rounded-xl border border-[#2D3743] bg-[#1E252C] p-3 flex flex-wrap items-center gap-2 animate-popover-up">
                <span className="text-xs font-medium text-[#8A96A3] mr-1">Virtual background:</span>
                {BG_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVirtualBg(opt.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                      virtualBg === opt.id
                        ? 'bg-[#15E8D8] text-[#0B1418] font-semibold'
                        : 'bg-[#161B21] border border-[#2D3743] text-white hover:border-[#15E8D8]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#8A96A3] px-1">
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noiseSuppression}
                    onChange={(e) => setNoiseSuppression(e.target.checked)}
                    className="accent-[#15E8D8]"
                  />
                  <Wand2 className="w-3.5 h-3.5 text-[#15E8D8]" />
                  Noise suppression
                </label>
                <button
                  type="button"
                  onClick={() => setMirrorLocal((m) => !m)}
                  className="inline-flex items-center gap-1.5 text-[#15E8D8] hover:underline font-medium"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  Mirror camera: {mirrorLocal ? 'On' : 'Off'}
                </button>
              </div>
              {mediaWarning && <span className="text-[#FDD663]">{mediaWarning}</span>}
            </div>
          </div>

          {/* Right Join Column */}
          <div className="lg:col-span-5 rounded-2xl border border-[#2D3743] bg-[#1E252C] p-6 sm:p-7 space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#15E8D8] uppercase tracking-wider">
                Ready to join?
              </p>
              <h1 className="text-2xl font-semibold text-white">{roomInfo.title}</h1>

              <div className="flex items-center gap-2 text-sm text-[#8A96A3] pt-1">
                <Users className="w-4 h-4 text-[#15E8D8]" />
                {connectionState === 'connecting' ? (
                  <span>Connecting to meeting server...</span>
                ) : connectionState === 'error' ? (
                  <span className="text-[#FF8A8E]">Unable to connect to meeting server</span>
                ) : roomInfo.participantCount === 0 ? (
                  <span>No one else is here yet</span>
                ) : (
                  <span>
                    {roomInfo.participantCount} participant
                    {roomInfo.participantCount > 1 ? 's' : ''} in this call
                  </span>
                )}
              </div>
              {connectionState === 'error' && connectionError && (
                <div className="rounded-xl border border-[#FF5A5F]/40 bg-[#FF5A5F]/15 p-3 text-xs text-[#FF8A8E] leading-relaxed">
                  {connectionError}
                </div>
              )}
              {connectionState === 'connected' &&
                roomInfo.participantCount === 0 &&
                !serverOrigin &&
                !profile.serverUrl && (
                  <p className="text-xs text-[#8A96A3] leading-relaxed">
                    Connected to local server. If joining someone else&apos;s meeting on another PC,
                    paste their full invite link (or enable Online Public Link on the host PC).
                  </p>
                )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#8A96A3] mb-1.5">
                Your name
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                disabled={joiningStatus === 'waiting'}
                className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2.5 text-sm text-white focus:border-[#15E8D8] focus:outline-none"
              />
            </div>

            {roomInfo.requiresPassword && roomInfo.participantCount > 0 && (
              <div>
                <label className="flex items-center gap-1.5 text-xs font-medium text-[#8A96A3] mb-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#15E8D8]" />
                  Meeting password
                </label>
                <input
                  type="text"
                  value={meetingPassword}
                  onChange={(e) => {
                    setMeetingPassword(e.target.value);
                    if (joiningStatus === 'rejected') {
                      setJoiningStatus('idle');
                      setRejectionReason('');
                    }
                  }}
                  placeholder="Enter 6-digit meeting password"
                  disabled={joiningStatus === 'waiting'}
                  className="w-full rounded-xl border border-[#2D3743] bg-[#161B21] px-3.5 py-2.5 text-sm font-mono text-white placeholder-[#6E7A87] focus:border-[#15E8D8] focus:outline-none"
                />
              </div>
            )}

            {joiningStatus === 'waiting' && (
              <div className="rounded-xl border border-[#15E8D8]/30 bg-[#15E8D8]/10 p-4 flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-[#15E8D8] animate-spin shrink-0" />
                <div>
                  <p className="text-sm font-medium text-white">
                    Asking to be let in...
                  </p>
                  <p className="text-xs text-[#8A96A3] mt-0.5">
                    The waiting room is enabled. You will join as soon as the host admits you.
                  </p>
                </div>
              </div>
            )}

            {joiningStatus === 'rejected' && (
              <div className="rounded-xl border border-[#FF5A5F]/40 bg-[#FF5A5F]/15 p-4 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-[#FF5A5F] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-medium text-[#FF8A8E]">Unable to join</p>
                  <p className="text-xs text-[#8A96A3] mt-0.5">{rejectionReason}</p>
                </div>
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              <button
                type="button"
                onClick={handleJoinClick}
                disabled={
                  connectionState !== 'connected' ||
                  joiningStatus === 'joining' ||
                  joiningStatus === 'waiting' ||
                  roomInfo.locked
                }
                className="flex-1 py-3 px-6 rounded-xl bg-[#15E8D8] text-[#0B1418] text-sm font-semibold hover:bg-[#12CFC0] disabled:opacity-60 active:scale-[0.98] transition-all cursor-pointer"
              >
                {connectionState === 'connecting'
                  ? 'Connecting...'
                  : connectionState === 'error'
                    ? 'Server unreachable'
                    : roomInfo.locked
                      ? 'Meeting locked'
                      : roomInfo.waitingRoomEnabled && roomInfo.participantCount > 0
                        ? 'Ask to join'
                        : joiningStatus === 'joining'
                          ? 'Joining...'
                          : 'Join now'}
              </button>
              <button
                type="button"
                onClick={onBack}
                className="py-3 px-5 rounded-xl border border-[#2D3743] bg-[#161B21] text-sm font-medium text-white hover:border-[#8A96A3]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
