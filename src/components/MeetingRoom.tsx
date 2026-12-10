import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Socket } from 'socket.io-client';
import {
  Bell,
  Megaphone,
  MonitorUp,
  Sparkles,
  Users,
  X,
  Check,
  AlertCircle,
  Info,
  MessageSquare,
  LayoutGrid,
  SwitchCamera,
  Home,
  Video,
  Calendar,
  LogOut,
  ChevronLeft,
  ChevronDown,
  Plus,
  Grid2X2,
  Rows2,
  Square,
  Settings,
} from 'lucide-react';
import {
  AISummary,
  ActionItem,
  AmbientMusicPreset,
  AttendanceRecord,
  AutoNote,
  BreakoutRoom,
  BreakoutState,
  ChatMessage,
  FloatingReaction,
  GameState,
  MeetingTopic,
  MoodEntry,
  Participant,
  Poll,
  RecordingState,
  RoomPermissions,
  TranscriptEntry,
  UserProfile,
  VideoLayoutMode,
  VirtualBackgroundMode,
  WaitingGuest,
  WhiteboardStroke,
} from '../types/meetsphere';
import {
  AudioNoiseProcessor,
  MeetingRecorder,
  VirtualBackgroundProcessor,
} from '../utils/mediaProcessor';
import { AmbientMusicPlayer, playSoftChime } from '../utils/ambientAudio';
import { CameraFacingMode, switchCameraTrack } from '../utils/cameraSwitch';
import { apiUrl, formatDuration, getServerBaseUrl, saveRecordingBlob, shareOrCopyInvite, buildMeetingShareUrl, resolveEffectiveShareBase } from '../utils/storage';
import { VideoGrid } from './room/VideoGrid';
import { ActiveSidePanel, BottomToolbar } from './room/BottomToolbar';
import { WhiteboardPanel } from './room/WhiteboardPanel';
import {
  ActivitiesPanel,
  BreakoutPanel,
  ChatPanel,
  MeetingInfoPanel,
  ParticipantsPanel,
} from './room/RoomSidePanels';
import { AIHubPanel } from './room/AIHubPanel';
import { ManagementPanel } from './room/ManagementPanel';
import {
  AttendancePanel,
  FocusAndWellnessPanel,
  GamesPanel,
  PollsPanel,
} from './room/InteractivePanels';

interface MeetingRoomProps {
  socket: Socket;
  initialRoomState: any;
  initialRawStream: MediaStream | null;
  initialMuted: boolean;
  initialVideoOff: boolean;
  initialNoiseSuppression: boolean;
  initialVirtualBg: VirtualBackgroundMode;
  initialFacingMode?: CameraFacingMode;
  initialMirrorLocal?: boolean;
  serverOrigin?: string;
  profile: UserProfile;
  onUpdateProfile: (profile: UserProfile) => void;
  onExitToDashboard: (notice?: string) => void;
}

export const MeetingRoom: React.FC<MeetingRoomProps> = ({
  socket,
  initialRoomState,
  initialRawStream,
  initialMuted,
  initialVideoOff,
  initialNoiseSuppression,
  initialVirtualBg,
  initialFacingMode = 'user',
  initialMirrorLocal = true,
  serverOrigin,
  profile,
  onUpdateProfile,
  onExitToDashboard,
}) => {
  const activeServerUrl = serverOrigin || profile.serverUrl;
  const rtcConfig: RTCConfiguration = useMemo(() => {
    const servers: RTCIceServer[] = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ];
    if (profile.turnUrl.trim()) {
      servers.push({
        urls: profile.turnUrl.trim(),
        username: profile.turnUsername.trim() || undefined,
        credential: profile.turnCredential.trim() || undefined,
      });
    }
    return {
      iceServers: servers,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
      iceCandidatePoolSize: 4,
    };
  }, [profile.turnUrl, profile.turnUsername, profile.turnCredential]);
  const code: string = initialRoomState.code;
  const title: string = initialRoomState.title || `MeetSphere (${code})`;
  const [roomPassword, setRoomPassword] = useState<string>(initialRoomState.password || '');

  const [self, setSelf] = useState<Participant>(initialRoomState.self);
  const [peers, setPeers] = useState<Participant[]>(initialRoomState.peers || []);
  const [waitingRoom, setWaitingRoom] = useState<WaitingGuest[]>(
    initialRoomState.waitingRoom || []
  );
  const [locked, setLocked] = useState<boolean>(Boolean(initialRoomState.locked));
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState<boolean>(
    Boolean(initialRoomState.waitingRoomEnabled)
  );
  const [permissions, setPermissions] = useState<RoomPermissions>(
    initialRoomState.permissions || {
      allowScreenShare: true,
      allowChat: true,
      allowMic: true,
      allowVideo: true,
      allowWhiteboard: true,
    }
  );

  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(
    initialRoomState.chatMessages || []
  );
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [transcript, setTranscript] = useState<TranscriptEntry[]>(
    initialRoomState.transcript || []
  );
  const [liveCaption, setLiveCaption] = useState<{ speaker: string; text: string } | null>(null);
  const [captionsOn, setCaptionsOn] = useState(false);

  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [whiteboardStrokes, setWhiteboardStrokes] = useState<WhiteboardStroke[]>(
    initialRoomState.whiteboardStrokes || []
  );

  const [breakout, setBreakout] = useState<BreakoutState>(
    initialRoomState.breakoutRooms || { active: false, rooms: [], endsAt: null }
  );
  const [breakoutNotice, setBreakoutNotice] = useState<string | null>(null);
  const [breakoutRemaining, setBreakoutRemaining] = useState<number | null>(null);

  const [recording, setRecording] = useState<RecordingState>(
    initialRoomState.recording || { active: false, startedBy: null, startedAt: null }
  );
  const [savedRecordingId, setSavedRecordingId] = useState<string | null>(null);

  const [aiSummary, setAiSummary] = useState<AISummary | null>(null);
  const [generatingSummary, setGeneratingSummary] = useState(false);

  // Advanced AI, Interactive, Security & Wellness State
  const [autoNotes, setAutoNotes] = useState<AutoNote[]>(initialRoomState.autoNotes || []);
  const [actionItems, setActionItems] = useState<ActionItem[]>(
    initialRoomState.actionItems || []
  );
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(
    initialRoomState.attendance || []
  );
  const [polls, setPolls] = useState<Poll[]>(initialRoomState.polls || []);
  const [moodConsent, setMoodConsent] = useState<boolean>(profile.moodConsent);
  const [myMood, setMyMood] = useState<MoodEntry['mood']>('Focused');
  const [moodSummary, setMoodSummary] = useState<MoodEntry[]>(
    initialRoomState.moodSummary || []
  );
  const [topics, setTopics] = useState<MeetingTopic[]>(initialRoomState.topics || []);
  const [tempChatSeconds, setTempChatSeconds] = useState<number>(
    Number(initialRoomState.tempChatSeconds) || 0
  );
  const [interpreterSocketId, setInterpreterSocketId] = useState<string | null>(
    initialRoomState.interpreterSocketId || null
  );
  const [signLanguageMode, setSignLanguageMode] = useState(false);
  const [gameState, setGameState] = useState<GameState>(initialRoomState.gameState || null);
  const [captionLanguage, setCaptionLanguage] = useState<string>(profile.captionLanguage || 'en');
  const [musicPreset, setMusicPreset] = useState<AmbientMusicPreset>('off');
  const [musicVolume, setMusicVolume] = useState<number>(0.08);
  const [breakMinutes, setBreakMinutes] = useState<number>(profile.breakReminderMinutes || 0);
  const [breakAlertOpen, setBreakAlertOpen] = useState(false);

  const ambientPlayerRef = useRef<AmbientMusicPlayer | null>(null);
  const captionLangRef = useRef<string>(captionLanguage);
  captionLangRef.current = captionLanguage;

  const [muted, setMuted] = useState(
    () =>
      initialMuted ||
      Boolean(
        initialRoomState.self?.muted ||
          initialRoomState.self?.micLocked ||
          (!initialRoomState.self?.isHost &&
            initialRoomState.permissions &&
            initialRoomState.permissions.allowMic === false)
      )
  );
  const isHostRef = useRef<boolean>(Boolean(initialRoomState.self?.isHost));
  isHostRef.current = Boolean(self.isHost);
  const mutedRef = useRef<boolean>(muted);
  mutedRef.current = muted;
  const prevAllowMicRef = useRef<boolean>(
    initialRoomState.permissions?.allowMic !== false
  );
  const isMicLockedByHost =
    !self.isHost && (self.micLocked === true || (!permissions.allowMic && self.micLocked !== false));
  const [videoOff, setVideoOff] = useState(initialVideoOff);
  const [noiseSuppression, setNoiseSuppression] = useState(initialNoiseSuppression);
  const [virtualBg, setVirtualBg] = useState<VirtualBackgroundMode>(initialVirtualBg);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>(initialFacingMode);
  const [mirrorLocal, setMirrorLocal] = useState<boolean>(initialMirrorLocal);
  const [screenSharing, setScreenSharing] = useState(false);
  const [handRaised, setHandRaised] = useState(false);

  const [layout, setLayout] = useState<VideoLayoutMode>('auto');
  const [pinnedSocketId, setPinnedSocketId] = useState<string | null>(null);
  const [activePanel, setActivePanel] = useState<ActiveSidePanel>(() =>
    typeof window !== 'undefined' && window.innerWidth >= 1024 ? 'management' : null
  );
  const [callElapsed, setCallElapsed] = useState(0);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [bannerNotice, setBannerNotice] = useState<string | null>(null);

  const [localCameraStream, setLocalCameraStream] = useState<MediaStream | null>(null);
  const [localScreenStream, setLocalScreenStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [remoteScreenStreams, setRemoteScreenStreams] = useState<Record<string, MediaStream>>({});

  // Refs for WebRTC & Media Processing
  const rawStreamRef = useRef<MediaStream | null>(initialRawStream);
  const processedAudioTrackRef = useRef<MediaStreamTrack | null>(null);
  const processedVideoTrackRef = useRef<MediaStreamTrack | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const audioProcRef = useRef<AudioNoiseProcessor | null>(null);
  const bgProcRef = useRef<VirtualBackgroundProcessor | null>(null);
  const recorderRef = useRef<MeetingRecorder | null>(null);
  const peerConnectionsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const screenSendersRef = useRef<Map<string, RTCRtpSender>>(new Map());
  const stageContainerRef = useRef<HTMLDivElement>(null);
  const ensureLiveMicTrackRef = useRef<() => Promise<boolean>>(async () => false);
  const activePanelRef = useRef<ActiveSidePanel>(activePanel);
  activePanelRef.current = activePanel;

  const joinedAtRef = useRef<number>(Date.now());
  const seenParticipantsRef = useRef<Set<string>>(new Set([initialRoomState.self.name]));

  useEffect(() => {
    const id = window.setInterval(() => {
      setCallElapsed(Math.floor((Date.now() - joinedAtRef.current) / 1000));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  const copyQuickInvite = async () => {
    try {
      const infoResp = await fetch(apiUrl('/api/server-info', activeServerUrl)).catch(() => null);
      const info = infoResp?.ok ? await infoResp.json() : null;
      const base = resolveEffectiveShareBase({
        namedTunnelConfigured: Boolean(info?.namedTunnelConfigured),
        canonicalUrl: info?.canonicalUrl,
        serverUrl: activeServerUrl,
        publicUrl: info?.publicUrl || null,
        lanUrl: info?.lanUrls?.[0] || null,
      });
      await shareOrCopyInvite({
        title,
        code,
        password: roomPassword || undefined,
        shareUrl: buildMeetingShareUrl(code, roomPassword || undefined, base),
      });
      setInviteCopied(true);
      window.setTimeout(() => setInviteCopied(false), 2200);
    } catch {
      setActivePanel('info');
    }
  };

  const showToast = useCallback((msg: string) => {
    setBannerNotice(msg);
    window.setTimeout(() => {
      setBannerNotice((cur) => (cur === msg ? null : cur));
    }, 4500);
  }, []);

  // Build outgoing audio & video tracks (send native WebRTC mic track so suspended AudioContext never silences voice)
  useEffect(() => {
    const raw = rawStreamRef.current;
    if (!raw) return;

    const rawAudio = raw.getAudioTracks()[0] || null;
    if (rawAudio) {
      rawAudio.enabled = !mutedRef.current;
      void rawAudio
        .applyConstraints({
          noiseSuppression,
          echoCancellation: true,
          autoGainControl: true,
        })
        .catch(() => {});
      processedAudioTrackRef.current = rawAudio;
    }

    const audioProc = new AudioNoiseProcessor();
    audioProc.init(raw, noiseSuppression);
    audioProcRef.current = audioProc;

    let outVideo: MediaStreamTrack | null = null;
    if (raw.getVideoTracks().length > 0) {
      if (virtualBg === 'none') {
        outVideo = raw.getVideoTracks()[0];
      } else {
        const bgProc = new VirtualBackgroundProcessor();
        outVideo = bgProc.start(raw, virtualBg);
        bgProcRef.current = bgProc;
      }
      if (outVideo) {
        outVideo.enabled = !videoOff;
        processedVideoTrackRef.current = outVideo;
      }
    }

    const combined = new MediaStream(
      [processedAudioTrackRef.current, processedVideoTrackRef.current].filter(
        (t): t is MediaStreamTrack => Boolean(t)
      )
    );
    setLocalCameraStream(combined);

    // Replace tracks on any existing peer connections (handles React StrictMode remounts cleanly)
    for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
      for (const sender of pc.getSenders()) {
        if (sender.track?.kind === 'audio' && processedAudioTrackRef.current) {
          void sender.replaceTrack(processedAudioTrackRef.current).catch(() => {});
        } else if (
          sender.track?.kind === 'video' &&
          sender !== screenSendersRef.current.get(peerId) &&
          processedVideoTrackRef.current
        ) {
          void sender.replaceTrack(processedVideoTrackRef.current).catch(() => {});
        }
      }
    }

    // Active speaker detection loop
    let lastSpeaking = false;
    const speakerInterval = window.setInterval(() => {
      const level = mutedRef.current ? 0 : audioProc.getAudioLevel();
      const speaking = level > 0.055;
      if (speaking !== lastSpeaking) {
        lastSpeaking = speaking;
        setSelf((prev) => ({ ...prev, activeSpeaker: speaking }));
        socket.emit('media-state-changed', { code, patch: { activeSpeaker: speaking } });
      }
    }, 280);

    return () => {
      clearInterval(speakerInterval);
      audioProc.dispose();
      bgProcRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync mute state on outgoing audio track
  useEffect(() => {
    if (processedAudioTrackRef.current) {
      processedAudioTrackRef.current.enabled = !muted;
    }
    if (rawStreamRef.current) {
      rawStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !muted;
      });
    }
  }, [muted]);

  // Sync videoOff state
  useEffect(() => {
    if (processedVideoTrackRef.current) {
      processedVideoTrackRef.current.enabled = !videoOff;
    }
    if (rawStreamRef.current) {
      rawStreamRef.current.getVideoTracks().forEach((t) => {
        t.enabled = !videoOff;
      });
    }
  }, [videoOff]);

  // Toggle noise suppression dynamically
  useEffect(() => {
    audioProcRef.current?.setNoiseSuppression(noiseSuppression);
    const audioTrack = rawStreamRef.current?.getAudioTracks()[0];
    if (audioTrack && audioTrack.readyState === 'live') {
      void audioTrack
        .applyConstraints({
          noiseSuppression,
          echoCancellation: true,
          autoGainControl: true,
        })
        .catch(() => {});
    }
  }, [noiseSuppression]);

  // Update virtual background dynamically & replace WebRTC sender tracks
  const applyVirtualBackground = useCallback(
    async (mode: VirtualBackgroundMode) => {
      setVirtualBg(mode);
      onUpdateProfile({ ...profile, virtualBackground: mode });
      const raw = rawStreamRef.current;
      if (!raw || raw.getVideoTracks().length === 0) return;

      bgProcRef.current?.stop();
      bgProcRef.current = null;

      let nextTrack: MediaStreamTrack | null = null;
      if (mode === 'none') {
        nextTrack = raw.getVideoTracks()[0];
      } else {
        const bgProc = new VirtualBackgroundProcessor();
        nextTrack = bgProc.start(raw, mode);
        bgProcRef.current = bgProc;
      }

      if (nextTrack) {
        nextTrack.enabled = !videoOff;
        processedVideoTrackRef.current = nextTrack;
        const nextStream = new MediaStream(
          [processedAudioTrackRef.current, nextTrack].filter((t): t is MediaStreamTrack =>
            Boolean(t)
          )
        );
        setLocalCameraStream(nextStream);

        for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
          const sender = pc
            .getSenders()
            .find((s) => s.track?.kind === 'video' && s !== screenSendersRef.current.get(peerId));
          if (sender) {
            await sender.replaceTrack(nextTrack).catch(() => {});
          }
        }
      }
    },
    [onUpdateProfile, profile, videoOff]
  );

  // Create RTCPeerConnection for a peer
  const createPeerConnection = useCallback(
    (peerSocketId: string) => {
      if (peerConnectionsRef.current.has(peerSocketId)) {
        return peerConnectionsRef.current.get(peerSocketId)!;
      }

      const pc = new RTCPeerConnection(rtcConfig);
      peerConnectionsRef.current.set(peerSocketId, pc);

      // Attach local audio & video tracks
      const tracksToSend = [
        processedAudioTrackRef.current,
        processedVideoTrackRef.current,
      ].filter((t): t is MediaStreamTrack => Boolean(t));

      const camStream = new MediaStream(tracksToSend);
      for (const track of tracksToSend) {
        const sender = pc.addTrack(track, camStream);
        if (track.kind === 'video') {
          try {
            const params = sender.getParameters();
            params.degradationPreference = 'maintain-framerate';
            if (params.encodings && params.encodings.length > 0) {
              params.encodings[0].maxBitrate = 900_000;
            }
            void sender.setParameters(params).catch(() => {});
          } catch {
            // ignore unsupported setParameters fields
          }
        }
      }

      // Ensure receive capability even if this client joined listen-only without mic or camera
      if (!processedAudioTrackRef.current) {
        pc.addTransceiver('audio', { direction: 'recvonly' });
      }
      if (!processedVideoTrackRef.current) {
        pc.addTransceiver('video', { direction: 'recvonly' });
      }

      // Attach screen share track if currently presenting
      if (screenStreamRef.current) {
        const scrTrack = screenStreamRef.current.getVideoTracks()[0];
        if (scrTrack) {
          const sender = pc.addTrack(scrTrack, screenStreamRef.current);
          screenSendersRef.current.set(peerSocketId, sender);
        }
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          socket.emit('webrtc-ice-candidate', {
            targetSocketId: peerSocketId,
            candidate: event.candidate,
          });
        }
      };

      pc.ontrack = (event) => {
        const track = event.track;
        const incomingStream = event.streams[0];
        try {
          const receiver = event.receiver as RTCRtpReceiver & {
            playoutDelayHint?: number;
            jitterBufferTarget?: number;
          };
          if ('playoutDelayHint' in receiver) {
            receiver.playoutDelayHint = 0.05;
          }
          if ('jitterBufferTarget' in receiver) {
            receiver.jitterBufferTarget = 40;
          }
        } catch {
          // ignore unsupported jitter buffer hints
        }
        setRemoteStreams((prev) => {
          const existing = prev[peerSocketId];
          if (!existing) {
            const initialTracks = incomingStream?.getTracks().length
              ? incomingStream.getTracks()
              : [track];
            return { ...prev, [peerSocketId]: new MediaStream(initialTracks) };
          }
          // Second distinct live video track from same peer = screen share
          const hasDifferentLiveVideo =
            track.kind === 'video' &&
            existing.getVideoTracks().some((t) => t.id !== track.id && t.readyState === 'live');
          if (hasDifferentLiveVideo) {
            setRemoteScreenStreams((scrPrev) => ({
              ...scrPrev,
              [peerSocketId]: incomingStream || new MediaStream([track]),
            }));
            return prev;
          }
          const merged = existing
            .getTracks()
            .filter((t) => t.id !== track.id && t.readyState === 'live');
          merged.push(track);
          return { ...prev, [peerSocketId]: new MediaStream(merged) };
        });
      };

      pc.onconnectionstatechange = () => {
        if (pc.connectionState === 'failed') {
          pc.restartIce();
        }
      };

      return pc;
    },
    [rtcConfig, socket]
  );

  // Socket.IO room & WebRTC signaling listeners
  useEffect(() => {
    const flushPendingIce = async (peerId: string, pc: RTCPeerConnection) => {
      const queued = pendingIceRef.current.get(peerId);
      if (!queued || queued.length === 0) return;
      pendingIceRef.current.delete(peerId);
      for (const cand of queued) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(cand));
        } catch {
          // ignore
        }
      }
    };

    const onPeerJoined = (peer: Participant) => {
      seenParticipantsRef.current.add(peer.name);
      setPeers((prev) => [...prev.filter((p) => p.socketId !== peer.socketId), peer]);
      // Prepare peer connection and wait for newcomer's offer (eliminates PreJoin->MeetingRoom mount race)
      createPeerConnection(peer.socketId);
    };

    const onWebrtcOffer = async ({
      fromSocketId,
      offer,
    }: {
      fromSocketId: string;
      offer: RTCSessionDescriptionInit;
    }) => {
      const pc = createPeerConnection(fromSocketId);
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(offer));
        await flushPendingIce(fromSocketId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('webrtc-answer', {
          targetSocketId: fromSocketId,
          answer,
        });
      } catch {
        // ignore
      }
    };

    const onWebrtcAnswer = async ({
      fromSocketId,
      answer,
    }: {
      fromSocketId: string;
      answer: RTCSessionDescriptionInit;
    }) => {
      const pc = peerConnectionsRef.current.get(fromSocketId);
      if (!pc) return;
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(answer));
        await flushPendingIce(fromSocketId, pc);
      } catch {
        // ignore
      }
    };

    const onIceCandidate = async ({
      fromSocketId,
      candidate,
    }: {
      fromSocketId: string;
      candidate: RTCIceCandidateInit;
    }) => {
      const pc = peerConnectionsRef.current.get(fromSocketId);
      if (!pc || !pc.remoteDescription) {
        const queue = pendingIceRef.current.get(fromSocketId) || [];
        queue.push(candidate);
        pendingIceRef.current.set(fromSocketId, queue);
        return;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // ignore
      }
    };

    const onPeerUpdated = ({
      socketId,
      patch,
    }: {
      socketId: string;
      patch: Partial<Participant>;
    }) => {
      if (socketId === socket.id) {
        setSelf((prev) => ({ ...prev, ...patch }));
      } else {
        setPeers((prev) =>
          prev.map((p) => (p.socketId === socketId ? { ...p, ...patch } : p))
        );
        if (patch.screenSharing === false) {
          setRemoteScreenStreams((prev) => {
            const copy = { ...prev };
            delete copy[socketId];
            return copy;
          });
        }
      }
    };

    const onPeerLeft = ({ socketId }: { socketId: string }) => {
      const pc = peerConnectionsRef.current.get(socketId);
      if (pc) {
        pc.close();
        peerConnectionsRef.current.delete(socketId);
      }
      screenSendersRef.current.delete(socketId);
      setPeers((prev) => prev.filter((p) => p.socketId !== socketId));
      setRemoteStreams((prev) => {
        const copy = { ...prev };
        delete copy[socketId];
        return copy;
      });
      setRemoteScreenStreams((prev) => {
        const copy = { ...prev };
        delete copy[socketId];
        return copy;
      });
    };

    const onWaitingRoomUpdated = (guests: WaitingGuest[]) => {
      setWaitingRoom(guests);
    };

    const onChatReceived = (msg: ChatMessage) => {
      setChatMessages((prev) => [...prev, msg]);
      if (activePanelRef.current !== 'chat' && msg.senderSocketId !== socket.id) {
        setUnreadChatCount((c) => c + 1);
      }
    };

    const onTranscriptReceived = async (entry: TranscriptEntry) => {
      const targetLang = captionLangRef.current;
      let displayText = entry.text;
      let translatedText: string | undefined;

      if (targetLang && targetLang !== 'en') {
        try {
          const resp = await fetch(apiUrl('/api/translate', activeServerUrl), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              text: entry.text,
              targetLang,
              apiKey: profile.geminiApiKey,
            }),
          });
          if (resp.ok) {
            const tr = await resp.json();
            if (tr?.translatedText) {
              translatedText = tr.translatedText;
              displayText = tr.translatedText;
            }
          }
        } catch {
          // keep original caption
        }
      }

      setLiveCaption({ speaker: entry.speakerName, text: displayText });
      if (entry.isFinal) {
        setTranscript((prev) => [...prev, { ...entry, translatedText }]);
      }
    };

    const onReactionReceived = (reaction: FloatingReaction) => {
      if (reaction.emoji === '👏' || reaction.emoji === '🎉') {
        playSoftChime('applause');
      }
      setReactions((prev) => [...prev, reaction]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== reaction.id));
      }, 2900);
    };

    const onHandshakeReceived = (hs: { fromName: string; toName: string }) => {
      playSoftChime('handshake');
      showToast(`🤝 ${hs.fromName} sent a virtual handshake to ${hs.toName}!`);
    };

    const onChatPurged = (remaining: ChatMessage[]) => {
      setChatMessages(remaining);
    };

    const onNotesUpdated = (notes: AutoNote[]) => setAutoNotes(notes);
    const onActionItemsUpdated = (items: ActionItem[]) => setActionItems(items);
    const onAttendanceUpdated = (att: AttendanceRecord[]) => setAttendance(att);
    const onPollsUpdated = (nextPolls: Poll[]) => setPolls(nextPolls);
    const onMoodUpdated = (summary: MoodEntry[]) => setMoodSummary(summary);
    const onTopicsUpdated = (nextTopics: MeetingTopic[]) => setTopics(nextTopics);
    const onInterpreterUpdated = (sid: string | null) => setInterpreterSocketId(sid);
    const onGameUpdated = (nextGame: GameState) => setGameState(nextGame);

    const onWhiteboardUpdated = ({ strokes }: { strokes: WhiteboardStroke[] }) => {
      setWhiteboardStrokes(strokes);
    };

    const onRoomSettingsUpdated = (data: {
      locked: boolean;
      waitingRoomEnabled: boolean;
      permissions: RoomPermissions;
      tempChatSeconds?: number;
      password?: string;
    }) => {
      setLocked(data.locked);
      setWaitingRoomEnabled(data.waitingRoomEnabled);
      setPermissions(data.permissions);
      const prevAllowMic = prevAllowMicRef.current;
      const nextAllowMic = data.permissions?.allowMic !== false;
      prevAllowMicRef.current = nextAllowMic;
      if (!isHostRef.current && data.permissions) {
        if (!nextAllowMic) {
          setMuted(true);
          setSelf((prev) => ({ ...prev, muted: true, micLocked: true }));
        } else if (!prevAllowMic && nextAllowMic) {
          setSelf((prev) => ({ ...prev, micLocked: false }));
        }
      }
      if (typeof data.tempChatSeconds === 'number') {
        setTempChatSeconds(data.tempChatSeconds);
      }
      if (typeof data.password === 'string') {
        setRoomPassword(data.password);
      }
    };

    const onForceMuted = (payload?: { locked?: boolean; reason?: string }) => {
      const lockedByHost = payload?.locked !== false;
      setMuted(true);
      setSelf((prev) => ({ ...prev, muted: true, micLocked: lockedByHost }));
      socket.emit('media-state-changed', { code, patch: { muted: true } });
      showToast(
        payload?.reason === 'host-locked'
          ? 'You cannot unmute until the host allows or unmutes you.'
          : 'The host muted everyone. You cannot unmute until allowed.'
      );
    };

    const onMicUnlocked = () => {
      setSelf((prev) => ({ ...prev, micLocked: false }));
      showToast('The host allowed participants to unmute.');
    };

    const onForceUnmuted = () => {
      setSelf((prev) => ({ ...prev, micLocked: false, muted: false }));
      setMuted(false);
      void ensureLiveMicTrackRef.current();
      socket.emit('media-state-changed', { code, patch: { muted: false } });
      showToast('The host unmuted your microphone.');
    };

    const onForceCamOn = async () => {
      const existingTrack = processedVideoTrackRef.current;
      if (existingTrack && existingTrack.readyState === 'live') {
        existingTrack.enabled = true;
        rawStreamRef.current?.getVideoTracks().forEach((t) => {
          t.enabled = true;
        });
        setVideoOff(false);
        setSelf((prev) => ({ ...prev, videoOff: false }));
        socket.emit('media-state-changed', { code, patch: { videoOff: false } });
        showToast('The host switched all cameras on.');
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        showToast('The host requested your camera on, but no camera device is accessible.');
        return;
      }

      try {
        const camStream = await navigator.mediaDevices.getUserMedia({
          video: profile.preferredCamId
            ? { deviceId: { exact: profile.preferredCamId } }
            : { facingMode },
        });
        const newRawTrack = camStream.getVideoTracks()[0];
        if (!newRawTrack) return;

        const baseAudio = rawStreamRef.current?.getAudioTracks() || [];
        const updatedRaw = new MediaStream([...baseAudio, newRawTrack]);
        rawStreamRef.current = updatedRaw;

        bgProcRef.current?.stop();
        bgProcRef.current = null;

        let outVideo: MediaStreamTrack = newRawTrack;
        if (virtualBg !== 'none') {
          const bgProc = new VirtualBackgroundProcessor();
          const processed = bgProc.start(updatedRaw, virtualBg);
          bgProcRef.current = bgProc;
          if (processed) outVideo = processed;
        }
        outVideo.enabled = true;
        processedVideoTrackRef.current = outVideo;

        const combined = new MediaStream(
          [processedAudioTrackRef.current, outVideo].filter((t): t is MediaStreamTrack =>
            Boolean(t)
          )
        );
        setLocalCameraStream(combined);

        for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
          const existingSender = pc
            .getSenders()
            .find((s) => s.track?.kind === 'video' && s !== screenSendersRef.current.get(peerId));
          if (existingSender) {
            await existingSender.replaceTrack(outVideo).catch(() => {});
          } else {
            pc.addTrack(outVideo, combined);
            try {
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socket.emit('webrtc-offer', { targetSocketId: peerId, offer });
            } catch {
              // ignore negotiation error
            }
          }
        }

        setVideoOff(false);
        setSelf((prev) => ({ ...prev, videoOff: false }));
        socket.emit('media-state-changed', { code, patch: { videoOff: false } });
        showToast('The host switched all cameras on.');
      } catch {
        showToast('The host requested your camera on, but camera permission was denied.');
      }
    };

    const onForceCamOff = () => {
      setVideoOff(true);
      setSelf((prev) => ({ ...prev, videoOff: true }));
      socket.emit('media-state-changed', { code, patch: { videoOff: true } });
      showToast('The host turned off your camera.');
    };

    const onBreakoutUpdated = ({
      breakoutRooms,
      participants: updatedList,
    }: {
      breakoutRooms: BreakoutState;
      participants: Participant[];
    }) => {
      setBreakout(breakoutRooms);
      const updatedSelf = updatedList.find((p) => p.socketId === socket.id);
      if (updatedSelf) setSelf(updatedSelf);
      setPeers(updatedList.filter((p) => p.socketId !== socket.id));
    };

    const onBreakoutAnnouncement = ({ message }: { message: string }) => {
      setBreakoutNotice(message);
      window.setTimeout(() => setBreakoutNotice(null), 8000);
    };

    const onRecordingUpdated = (rec: RecordingState) => {
      setRecording(rec);
    };

    const onHostTransferred = ({
      newHostSocketId,
      newHostName,
    }: {
      newHostSocketId: string;
      newHostName: string;
    }) => {
      if (newHostSocketId === socket.id) {
        setSelf((prev) => ({ ...prev, isHost: true }));
        showToast('You are now the meeting host.');
      } else {
        setPeers((prev) =>
          prev.map((p) => ({ ...p, isHost: p.socketId === newHostSocketId }))
        );
        showToast(`${newHostName} is now the meeting host.`);
      }
    };

    const onRemovedByHost = ({ reason }: { reason: string }) => {
      cleanupAndExit(reason);
    };

    const onMeetingEnded = ({ reason }: { reason: string }) => {
      cleanupAndExit(reason);
    };

    socket.on('peer-joined', onPeerJoined);
    socket.on('webrtc-offer', onWebrtcOffer);
    socket.on('webrtc-answer', onWebrtcAnswer);
    socket.on('webrtc-ice-candidate', onIceCandidate);
    socket.on('peer-updated', onPeerUpdated);
    socket.on('peer-left', onPeerLeft);
    socket.on('waiting-room-updated', onWaitingRoomUpdated);
    socket.on('chat-received', onChatReceived);
    socket.on('chat-purged', onChatPurged);
    socket.on('transcript-received', onTranscriptReceived);
    socket.on('reaction-received', onReactionReceived);
    socket.on('handshake-received', onHandshakeReceived);
    socket.on('notes-updated', onNotesUpdated);
    socket.on('action-items-updated', onActionItemsUpdated);
    socket.on('attendance-updated', onAttendanceUpdated);
    socket.on('polls-updated', onPollsUpdated);
    socket.on('mood-updated', onMoodUpdated);
    socket.on('topics-updated', onTopicsUpdated);
    socket.on('interpreter-updated', onInterpreterUpdated);
    socket.on('game-updated', onGameUpdated);
    socket.on('whiteboard-updated', onWhiteboardUpdated);
    socket.on('room-settings-updated', onRoomSettingsUpdated);
    socket.on('force-muted', onForceMuted);
    socket.on('mic-unlocked', onMicUnlocked);
    socket.on('force-unmuted', onForceUnmuted);
    socket.on('force-cam-on', onForceCamOn);
    socket.on('force-cam-off', onForceCamOff);
    socket.on('breakout-updated', onBreakoutUpdated);
    socket.on('breakout-announcement', onBreakoutAnnouncement);
    socket.on('recording-updated', onRecordingUpdated);
    socket.on('host-transferred', onHostTransferred);
    socket.on('removed-by-host', onRemovedByHost);
    socket.on('meeting-ended', onMeetingEnded);

    // Initiate offers to all existing peers once MeetingRoom listeners are attached
    for (const p of initialRoomState.peers || []) {
      seenParticipantsRef.current.add(p.name);
      const pc = createPeerConnection(p.socketId);
      if (pc.signalingState === 'stable' && !pc.localDescription) {
        void pc
          .createOffer()
          .then((offer) => pc.setLocalDescription(offer).then(() => offer))
          .then((offer) => {
            socket.emit('webrtc-offer', { targetSocketId: p.socketId, offer });
          })
          .catch(() => {});
      }
    }

    return () => {
      socket.off('peer-joined', onPeerJoined);
      socket.off('webrtc-offer', onWebrtcOffer);
      socket.off('webrtc-answer', onWebrtcAnswer);
      socket.off('webrtc-ice-candidate', onIceCandidate);
      socket.off('peer-updated', onPeerUpdated);
      socket.off('peer-left', onPeerLeft);
      socket.off('waiting-room-updated', onWaitingRoomUpdated);
      socket.off('chat-received', onChatReceived);
      socket.off('chat-purged', onChatPurged);
      socket.off('transcript-received', onTranscriptReceived);
      socket.off('reaction-received', onReactionReceived);
      socket.off('handshake-received', onHandshakeReceived);
      socket.off('notes-updated', onNotesUpdated);
      socket.off('action-items-updated', onActionItemsUpdated);
      socket.off('attendance-updated', onAttendanceUpdated);
      socket.off('polls-updated', onPollsUpdated);
      socket.off('mood-updated', onMoodUpdated);
      socket.off('topics-updated', onTopicsUpdated);
      socket.off('interpreter-updated', onInterpreterUpdated);
      socket.off('game-updated', onGameUpdated);
      socket.off('whiteboard-updated', onWhiteboardUpdated);
      socket.off('room-settings-updated', onRoomSettingsUpdated);
      socket.off('force-muted', onForceMuted);
      socket.off('mic-unlocked', onMicUnlocked);
      socket.off('force-unmuted', onForceUnmuted);
      socket.off('force-cam-on', onForceCamOn);
      socket.off('force-cam-off', onForceCamOff);
      socket.off('breakout-updated', onBreakoutUpdated);
      socket.off('breakout-announcement', onBreakoutAnnouncement);
      socket.off('recording-updated', onRecordingUpdated);
      socket.off('host-transferred', onHostTransferred);
      socket.off('removed-by-host', onRemovedByHost);
      socket.off('meeting-ended', onMeetingEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Breakout timer countdown
  useEffect(() => {
    if (!breakout.active || !breakout.endsAt) {
      setBreakoutRemaining(null);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.floor((breakout.endsAt! - Date.now()) / 1000));
      setBreakoutRemaining(rem);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [breakout.active, breakout.endsAt]);

  // Live Captions / Speech Recognition
  useEffect(() => {
    if (!captionsOn || muted) return;
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: any; webkitSpeechRecognition?: any })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: any }).webkitSpeechRecognition;

    if (!SpeechRec) {
      showToast('Live speech recognition is supported in Chrome & Edge; displaying remote captions.');
      return;
    }

    const recognition = new SpeechRec();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    let stopped = false;

    recognition.onresult = (event: any) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const text = res[0]?.transcript?.trim();
        if (text) {
          socket.emit('send-transcript', {
            code,
            text,
            isFinal: res.isFinal,
          });
        }
      }
    };

    recognition.onend = () => {
      if (!stopped) {
        try {
          recognition.start();
        } catch {
          // ignore restart error
        }
      }
    };

    try {
      recognition.start();
    } catch {
      // ignore
    }

    return () => {
      stopped = true;
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    };
  }, [captionsOn, muted, code, socket, showToast]);

  // Clear unread chat badge when Chat panel is opened
  useEffect(() => {
    if (activePanel === 'chat') {
      setUnreadChatCount(0);
    }
  }, [activePanel]);

  const ensureLiveMicTrack = useCallback(async (): Promise<boolean> => {
    const existingAudio = processedAudioTrackRef.current;
    if (existingAudio && existingAudio.readyState === 'live') {
      return true;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      return false;
    }
    try {
      const micStream = await navigator.mediaDevices.getUserMedia({
        audio: profile.preferredMicId
          ? {
              deviceId: { exact: profile.preferredMicId },
              noiseSuppression,
              echoCancellation: true,
              autoGainControl: true,
            }
          : {
              noiseSuppression,
              echoCancellation: true,
              autoGainControl: true,
            },
      });
      const newAudioTrack = micStream.getAudioTracks()[0];
      if (!newAudioTrack) return false;

      const videoTracks = rawStreamRef.current?.getVideoTracks() || [];
      const updatedRaw = new MediaStream([newAudioTrack, ...videoTracks]);
      rawStreamRef.current = updatedRaw;
      processedAudioTrackRef.current = newAudioTrack;

      const audioProc = new AudioNoiseProcessor();
      audioProc.init(updatedRaw, noiseSuppression);
      audioProcRef.current?.dispose();
      audioProcRef.current = audioProc;

      const combined = new MediaStream(
        [newAudioTrack, processedVideoTrackRef.current].filter(
          (t): t is MediaStreamTrack => Boolean(t)
        )
      );
      setLocalCameraStream(combined);

      for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
        const audioTransceiver = pc
          .getTransceivers()
          .find((t) => t.receiver.track?.kind === 'audio' || t.sender.track?.kind === 'audio');
        if (audioTransceiver) {
          if (audioTransceiver.direction === 'recvonly') {
            audioTransceiver.direction = 'sendrecv';
          }
          await audioTransceiver.sender.replaceTrack(newAudioTrack).catch(() => {});
        } else {
          pc.addTrack(newAudioTrack, combined);
        }
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc-offer', { targetSocketId: peerId, offer });
        } catch {
          // ignore
        }
      }
      return true;
    } catch {
      return false;
    }
  }, [code, noiseSuppression, profile.preferredMicId, socket]);
  ensureLiveMicTrackRef.current = ensureLiveMicTrack;

  const toggleMic = async () => {
    if (muted && isMicLockedByHost) {
      showToast('Microphone is locked by the host. Wait until they allow unmuting.');
      return;
    }
    audioProcRef.current?.resume();
    const next = !muted;

    if (!next) {
      const ok = await ensureLiveMicTrack();
      if (!ok) {
        showToast('Microphone permission denied or unavailable.');
        return;
      }
    }

    setMuted(next);
    setSelf((prev) => ({ ...prev, muted: next }));
    socket.emit('media-state-changed', { code, patch: { muted: next } });
  };

  const handleSetAllowMic = (allowed: boolean) => {
    setPermissions((prev) => ({ ...prev, allowMic: allowed }));
    if (allowed) {
      socket.emit('host-unmute-peer', {
        code,
        targetSocketId: 'all',
        unmuteNow: false,
      });
    } else {
      socket.emit('host-mute-peer', { code, targetSocketId: 'all' });
    }
    socket.emit('host-update-settings', {
      code,
      permissions: { allowMic: allowed },
    });
  };

  const toggleCam = () => {
    const next = !videoOff;
    setVideoOff(next);
    setSelf((prev) => ({ ...prev, videoOff: next }));
    socket.emit('media-state-changed', { code, patch: { videoOff: next } });
  };

  const handleSwitchCamera = async () => {
    try {
      const res = await switchCameraTrack(rawStreamRef.current, facingMode);
      rawStreamRef.current = res.stream;
      setFacingMode(res.nextFacing);

      if (!res.switchedHardware) {
        showToast('Only one camera detected. Use "Mirror camera" in Camera options to reverse view.');
        return;
      }

      setMirrorLocal(res.nextFacing === 'user');
      if (videoOff) {
        setVideoOff(false);
        setSelf((prev) => ({ ...prev, videoOff: false }));
        socket.emit('media-state-changed', { code, patch: { videoOff: false } });
      }

      bgProcRef.current?.stop();
      bgProcRef.current = null;

      let outTrack: MediaStreamTrack = res.newTrack;
      if (virtualBg !== 'none') {
        const bgProc = new VirtualBackgroundProcessor();
        const processed = bgProc.start(res.stream, virtualBg);
        bgProcRef.current = bgProc;
        if (processed) outTrack = processed;
      }

      outTrack.enabled = true;
      processedVideoTrackRef.current = outTrack;
      const nextStream = new MediaStream(
        [processedAudioTrackRef.current, outTrack].filter((t): t is MediaStreamTrack =>
          Boolean(t)
        )
      );
      setLocalCameraStream(nextStream);

      for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
        const sender = pc
          .getSenders()
          .find((s) => s.track?.kind === 'video' && s !== screenSendersRef.current.get(peerId));
        if (sender) {
          await sender.replaceTrack(outTrack).catch(() => {});
        } else {
          try {
            pc.addTrack(outTrack, nextStream);
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            socket.emit('webrtc-offer', { targetSocketId: peerId, offer });
          } catch {
            // ignore
          }
        }
      }

      showToast(
        res.nextFacing === 'environment'
          ? 'Switched to rear camera.'
          : 'Switched to front camera.'
      );
    } catch {
      showToast('Unable to switch camera on this device.');
    }
  };

  const toggleHand = () => {
    const next = !handRaised;
    setHandRaised(next);
    setSelf((prev) => ({ ...prev, handRaised: next }));
    socket.emit('media-state-changed', { code, patch: { handRaised: next } });
  };

  const stopScreenShare = useCallback(async () => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    setLocalScreenStream(null);
    setScreenSharing(false);
    setSelf((prev) => ({ ...prev, screenSharing: false }));
    socket.emit('media-state-changed', { code, patch: { screenSharing: false } });

    for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
      const sender = screenSendersRef.current.get(peerId);
      if (sender) {
        try {
          pc.removeTrack(sender);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc-offer', { targetSocketId: peerId, offer });
        } catch {
          // ignore
        }
        screenSendersRef.current.delete(peerId);
      }
    }
  }, [code, socket]);

  const toggleScreenShare = async () => {
    if (screenSharing) {
      await stopScreenShare();
      return;
    }
    if (!permissions.allowScreenShare && !self.isHost) {
      showToast('Screen sharing has been disabled by the host.');
      return;
    }
    try {
      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = displayStream;
      setLocalScreenStream(displayStream);
      setScreenSharing(true);
      setSelf((prev) => ({ ...prev, screenSharing: true }));
      socket.emit('media-state-changed', { code, patch: { screenSharing: true } });

      const track = displayStream.getVideoTracks()[0];
      track.onended = () => {
        void stopScreenShare();
      };

      for (const [peerId, pc] of peerConnectionsRef.current.entries()) {
        try {
          const sender = pc.addTrack(track, displayStream);
          screenSendersRef.current.set(peerId, sender);
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          socket.emit('webrtc-offer', { targetSocketId: peerId, offer });
        } catch {
          // ignore
        }
      }
    } catch {
      // user canceled screen picker
    }
  };

  const toggleRecording = async () => {
    if (recording.active) {
      const blob = await recorderRef.current?.stop();
      socket.emit('recording-state', { code, active: false });
      if (blob && blob.size > 0) {
        const recId = `rec-${Date.now()}`;
        await saveRecordingBlob(recId, blob);
        setSavedRecordingId(recId);
        showToast('Recording saved to Recent Meeting History.');
      }
    } else {
      const recorder = new MeetingRecorder();
      const videos = Array.from(
        stageContainerRef.current?.querySelectorAll('video') || []
      ) as HTMLVideoElement[];
      const audioStreams: MediaStream[] = [];
      if (localCameraStream) audioStreams.push(localCameraStream);
      Object.values(remoteStreams).forEach((s) => audioStreams.push(s));

      recorder.start(videos, audioStreams, title);
      recorderRef.current = recorder;
      socket.emit('recording-state', { code, active: true });
      showToast('Recording started.');
    }
  };

  const generateSummaryNow = async () => {
    setGeneratingSummary(true);
    try {
      const resp = await fetch(apiUrl('/api/summarize', activeServerUrl), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          transcript,
          chatMessages,
          participants: Array.from(seenParticipantsRef.current),
          durationSeconds: Math.floor((Date.now() - joinedAtRef.current) / 1000),
          apiKey: profile.geminiApiKey,
        }),
      });
      if (resp.ok) {
        const data: AISummary = await resp.json();
        setAiSummary(data);
      }
    } finally {
      setGeneratingSummary(false);
    }
  };

  const cleanupAndExit = useCallback(
    async (notice?: string) => {
      let recId = savedRecordingId;
      if (recorderRef.current) {
        const blob = await recorderRef.current.stop();
        if (blob && blob.size > 0) {
          recId = `rec-${Date.now()}`;
          await saveRecordingBlob(recId, blob).catch(() => {});
        }
      }

      // Persist meeting history & AI summary
      const durationSeconds = Math.max(1, Math.floor((Date.now() - joinedAtRef.current) / 1000));
      try {
        await fetch(apiUrl('/api/history', activeServerUrl), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            code,
            title,
            startedAt: new Date(joinedAtRef.current).toISOString(),
            endedAt: new Date().toISOString(),
            durationSeconds,
            participants: Array.from(seenParticipantsRef.current),
            chatCount: chatMessages.length,
            hasRecording: Boolean(recId),
            recordingId: recId,
            transcript,
            chatMessages,
            attendance,
            autoNotes,
            actionItems,
            topics,
            summary: aiSummary,
            apiKey: profile.geminiApiKey,
          }),
        });
      } catch {
        // ignore network errors on exit
      }

      ambientPlayerRef.current?.stop();
      rawStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      bgProcRef.current?.stop();
      audioProcRef.current?.dispose();
      peerConnectionsRef.current.forEach((pc) => pc.close());
      peerConnectionsRef.current.clear();

      socket.emit('leave-room');
      socket.disconnect();
      onExitToDashboard(notice);
    },
    [
      activeServerUrl,
      actionItems,
      aiSummary,
      attendance,
      autoNotes,
      chatMessages,
      code,
      onExitToDashboard,
      profile.geminiApiKey,
      savedRecordingId,
      socket,
      title,
      topics,
      transcript,
    ]
  );

  // Scoped participants & chat for active breakout room
  const allParticipants = useMemo(() => [self, ...peers], [self, peers]);

  // Auto-duck background music when anyone speaks
  useEffect(() => {
    const someoneSpeaking = allParticipants.some((p) => p.activeSpeaker && !p.muted);
    ambientPlayerRef.current?.setDucking(someoneSpeaking);
  }, [allParticipants]);

  // Meeting Break Reminder timer
  useEffect(() => {
    if (!breakMinutes || breakMinutes <= 0) return;
    const t = window.setInterval(() => setBreakAlertOpen(true), breakMinutes * 60 * 1000);
    return () => clearInterval(t);
  }, [breakMinutes]);
  const visiblePeers = useMemo(
    () => peers.filter((p) => (p.breakoutRoomId || null) === (self.breakoutRoomId || null)),
    [peers, self.breakoutRoomId]
  );

  const tiles = useMemo(() => {
    const list = [
      {
        participant: self,
        stream: localCameraStream,
        isLocal: true,
        isScreenShare: false,
      },
      ...visiblePeers.map((p) => ({
        participant: p,
        stream: remoteStreams[p.socketId] || null,
        isLocal: false,
        isScreenShare: false,
      })),
    ];

    if (localScreenStream && screenSharing) {
      list.unshift({
        participant: self,
        stream: localScreenStream,
        isLocal: true,
        isScreenShare: true,
      });
    }

    for (const p of visiblePeers) {
      if (p.screenSharing && remoteScreenStreams[p.socketId]) {
        list.unshift({
          participant: p,
          stream: remoteScreenStreams[p.socketId],
          isLocal: false,
          isScreenShare: true,
        });
      }
    }

    return list;
  }, [
    self,
    visiblePeers,
    localCameraStream,
    localScreenStream,
    screenSharing,
    remoteStreams,
    remoteScreenStreams,
  ]);

  const scopedChat = useMemo(
    () =>
      chatMessages.filter(
        (m) => (m.breakoutRoomId || null) === (self.breakoutRoomId || null)
      ),
    [chatMessages, self.breakoutRoomId]
  );

  const activeBreakoutName = self.breakoutRoomId
    ? breakout.rooms.find((r) => r.id === self.breakoutRoomId)?.name || 'Breakout'
    : null;

  return (
    <div className="h-[100dvh] w-full bg-[#161B21] text-white flex overflow-hidden animate-stage-enter">
      {/* Desktop Left Studio Rail (matching reference UI) */}
      <nav
        aria-label="Meeting room navigation"
        className="hidden md:flex flex-col items-center justify-between w-[64px] py-4 border-r border-[#262F3A] bg-[#161B21] shrink-0 z-20"
      >
        <div className="flex flex-col items-center gap-5">
          <button
            type="button"
            onClick={() => setActivePanel(activePanel === 'info' ? null : 'info')}
            title="MeetSphere Room Details"
            className="focus:outline-none hover:scale-105 transition-transform"
          >
            <svg width="34" height="34" viewBox="0 0 36 36" fill="none" aria-hidden="true">
              <circle cx="18" cy="18" r="17" fill="#15E8D8" />
              <polygon points="14.2,11.8 25.2,18 14.2,24.2" fill="#161B21" />
            </svg>
          </button>

          <div className="flex flex-col items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'info' ? null : 'info')}
              title="Meeting Overview & Invite"
              aria-label="Meeting overview"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                activePanel === 'info'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Home className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'management' ? null : 'management')}
              title="Room & Management (Poll & To Do)"
              aria-label="Meeting stage"
              className="w-10 h-10 rounded-xl flex items-center justify-center bg-[#15E8D8]/15 text-[#15E8D8] transition-colors"
            >
              <Video className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'participants' ? null : 'participants')}
              title="Participants & Host Controls"
              aria-label="Participants"
              className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                activePanel === 'participants'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Users className="w-[18px] h-[18px]" />
              {self.isHost && waitingRoom.length > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#15E8D8]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'focus' ? null : 'focus')}
              title="Time Tracker & Ambient Music"
              aria-label="Time tracker and focus"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                activePanel === 'focus'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Calendar className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'ai-summary' ? null : 'ai-summary')}
              title="AI Notes & Summary"
              aria-label="AI Summary"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                activePanel === 'ai-summary'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Bell className="w-[18px] h-[18px]" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'activities' ? null : 'activities')}
              title="Activities & Tools"
              aria-label="Activities and tools"
              className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
                activePanel === 'activities'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Settings className="w-[18px] h-[18px]" />
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void cleanupAndExit()}
          title="Leave meeting"
          aria-label="Leave meeting"
          className="w-10 h-10 rounded-xl flex items-center justify-center text-[#8A96A3] hover:bg-[#FF5A5F]/15 hover:text-[#FF8A8E] transition-colors"
        >
          <LogOut className="w-[18px] h-[18px]" />
        </button>
      </nav>

      {/* Main Meeting Column */}
      <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
        {/* Desktop Header Bar */}
        <header className="hidden sm:flex items-center justify-between px-4 lg:px-6 h-14 border-b border-[#262F3A] shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => void cleanupAndExit()}
              aria-label="Back to dashboard"
              title="Leave meeting"
              className="p-1.5 rounded-xl text-[#8A96A3] hover:bg-[#1E252C] hover:text-white transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <h1 className="text-base font-semibold text-white truncate">{title}</h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-[#15E8D8]/15 text-[#15E8D8] text-xs font-semibold shrink-0">
              <Users className="w-3.5 h-3.5" />
              {activeBreakoutName || 'Group'}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setLayout('spotlight')}
              title="Spotlight layout"
              aria-label="Spotlight layout"
              className={`p-2 rounded-xl transition-colors ${
                layout === 'spotlight'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Square className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('auto')}
              title="Auto smart layout"
              aria-label="Auto layout"
              className={`p-2 rounded-xl transition-colors ${
                layout === 'auto'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Rows2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setLayout('grid')}
              title="Tiled grid layout"
              aria-label="Grid layout"
              className={`p-2 rounded-xl transition-colors ${
                layout === 'grid'
                  ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
                  : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
              }`}
            >
              <Grid2X2 className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Mobile Top Bar (< sm) */}
        <div className="sm:hidden px-3 h-12 border-b border-[#262F3A] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-white truncate">{title}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#15E8D8]/15 text-[#15E8D8] text-[10px] font-semibold shrink-0">
              {allParticipants.length}
            </span>
            {recording.active && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#2E1F24] text-[#FF8A8E] text-[10px] font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-[#FF5A5F] animate-pulse" />
                REC
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => void handleSwitchCamera()}
              aria-label="Flip camera"
              title="Flip / Switch camera"
              className="p-2 rounded-xl text-white hover:bg-[#1E252C]"
            >
              <SwitchCamera className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'management' ? null : 'management')}
              aria-label="Management, Polls & To Do"
              className={`p-2 rounded-xl ${
                activePanel === 'management' ? 'bg-[#15E8D8]/15 text-[#15E8D8]' : 'text-[#15E8D8] hover:bg-[#1E252C]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'participants' ? null : 'participants')}
              aria-label="Participants"
              className="relative px-2 py-1.5 rounded-xl text-white hover:bg-[#1E252C] inline-flex items-center gap-1 text-xs"
            >
              <Users className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setActivePanel(activePanel === 'chat' ? null : 'chat')}
              aria-label="Chat"
              className="relative p-2 rounded-xl text-white hover:bg-[#1E252C]"
            >
              <MessageSquare className="w-4 h-4" />
              {unreadChatCount > 0 && activePanel !== 'chat' && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#15E8D8]" />
              )}
            </button>
          </div>
        </div>

      {/* Top Status Strip (Presentations / Breakout / Waiting Room Alerts) */}
      {(screenSharing ||
        breakout.active ||
        (self.isHost && waitingRoom.length > 0) ||
        breakoutNotice ||
        bannerNotice) && (
        <div className="px-4 pt-3 flex flex-wrap items-center justify-center gap-2 z-20">
          {screenSharing && (
            <div className="inline-flex items-center gap-3 px-4 py-1.5 rounded-full bg-[#15E8D8] text-[#0B1418] text-xs font-semibold shadow">
              <MonitorUp className="w-3.5 h-3.5" />
              You are presenting your screen
              <button
                type="button"
                onClick={() => void stopScreenShare()}
                className="px-2.5 py-0.5 rounded-full bg-[#161B21] text-white font-semibold hover:bg-[#1E252C]"
              >
                Stop presenting
              </button>
            </div>
          )}

          {breakout.active && (
            <div className="inline-flex items-center gap-2.5 px-4 py-1.5 rounded-full bg-[#1E252C] border border-[#2D3743] text-xs">
              <span className="font-medium text-[#15E8D8]">
                {activeBreakoutName || 'Main room'}
              </span>
              {breakoutRemaining !== null && (
                <span className="font-mono text-[#E2E8F0]">
                  {formatDuration(breakoutRemaining)}
                </span>
              )}
              <button
                type="button"
                onClick={() => setActivePanel('breakout')}
                className="text-[#15E8D8] hover:underline font-medium"
              >
                Switch room
              </button>
            </div>
          )}

          {self.isHost && waitingRoom.length > 0 && (
            <div className="inline-flex items-center gap-3 px-4 py-1.5 rounded-full bg-[#1E252C] border border-[#15E8D8] text-xs shadow">
              <Users className="w-3.5 h-3.5 text-[#15E8D8]" />
              <span>
                <strong>{waitingRoom[0].name}</strong>
                {waitingRoom.length > 1 ? ` +${waitingRoom.length - 1}` : ''} wants to join
              </span>
              <button
                type="button"
                onClick={() =>
                  socket.emit('admit-waiting', { code, targetSocketId: waitingRoom[0].socketId })
                }
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#15E8D8] text-[#0B1418] font-semibold font-medium"
              >
                <Check className="w-3 h-3" /> Admit
              </button>
              <button
                type="button"
                onClick={() => setActivePanel('participants')}
                className="text-[#15E8D8] hover:underline"
              >
                View all
              </button>
            </div>
          )}

          {breakoutNotice && (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#15E8D8]/20 border border-[#15E8D8]/40 text-xs text-[#E2E8F0]">
              <Megaphone className="w-3.5 h-3.5 text-[#15E8D8]" />
              <span>Broadcast: {breakoutNotice}</span>
            </div>
          )}

          {bannerNotice && (
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-[#303134] border border-[#5F6368] text-xs text-white">
              <Bell className="w-3.5 h-3.5 text-[#15E8D8]" />
              <span>{bannerNotice}</span>
              <button
                type="button"
                onClick={() => setBannerNotice(null)}
                className="text-[#8A96A3] hover:text-white"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Main Stage + Optional Side Drawer */}
      <div className="flex-1 min-h-0 p-3 sm:p-4 flex gap-4 relative">
        <div
          ref={stageContainerRef}
          className="flex-1 min-w-0 min-h-0 flex flex-col gap-3 relative"
        >
          {/* Stage Action Bar (Participants Pill + Invite + Elapsed/REC Pill) */}
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setActivePanel(activePanel === 'participants' ? null : 'participants')}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#1E252C] border border-[#2D3743] hover:border-[#15E8D8] text-xs font-medium text-white transition-colors cursor-pointer"
              >
                <Users className="w-3.5 h-3.5 text-[#8A96A3]" />
                <span>{allParticipants.length}</span>
                <ChevronDown className="w-3.5 h-3.5 text-[#8A96A3]" />
              </button>

              <button
                type="button"
                onClick={() => void copyQuickInvite()}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15E8D8] hover:text-[#4AF5E8] transition-colors cursor-pointer truncate"
              >
                <span className="w-5 h-5 rounded-md bg-[#15E8D8] text-[#0B1418] flex items-center justify-center shrink-0">
                  {inviteCopied ? <Check className="w-3 h-3 stroke-[3]" /> : <Plus className="w-3.5 h-3.5 stroke-[2.5]" />}
                </span>
                <span className="truncate">{inviteCopied ? 'Invite link copied!' : 'Invite a participant'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => void toggleRecording()}
              title={recording.active ? 'Recording active — click to stop' : 'Click to record meeting'}
              className={`inline-flex items-center gap-2 px-3 py-1 rounded-xl border text-xs font-mono transition-colors shrink-0 cursor-pointer ${
                recording.active
                  ? 'bg-[#2E1F24] border-[#FF5A5F]/50 text-[#FF8A8E]'
                  : 'bg-[#1E252C] border-[#2D3743] text-[#E2E8F0] hover:border-[#FF5A5F]/50'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  recording.active ? 'bg-[#FF5A5F] animate-pulse' : 'bg-[#FF5A5F]'
                }`}
              />
              {formatDuration(callElapsed)}
            </button>
          </div>

          {whiteboardOpen ? (
            <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-3">
              <div className="flex-1 min-h-0">
                <WhiteboardPanel
                  strokes={whiteboardStrokes}
                  userId={profile.userId}
                  canDraw={permissions.allowWhiteboard || self.isHost}
                  onAddStroke={(stroke) => {
                    setWhiteboardStrokes((prev) => [...prev, stroke]);
                    socket.emit('whiteboard-action', {
                      code,
                      action: { type: 'add', stroke },
                    });
                  }}
                  onUndo={() => {
                    socket.emit('whiteboard-action', { code, action: { type: 'undo' } });
                    setWhiteboardStrokes((prev) => prev.slice(0, -1));
                  }}
                  onClear={() => {
                    setWhiteboardStrokes([]);
                    socket.emit('whiteboard-action', { code, action: { type: 'clear' } });
                  }}
                  onClose={() => setWhiteboardOpen(false)}
                />
              </div>
              <div className="hidden xl:block w-64 shrink-0">
                <VideoGrid
                  tiles={tiles.slice(0, 4)}
                  layout="grid"
                  pinnedSocketId={pinnedSocketId}
                  mirrorLocal={mirrorLocal}
                  onTogglePin={(id) =>
                    setPinnedSocketId((cur) => (cur === id ? null : id))
                  }
                />
              </div>
            </div>
          ) : (
            <VideoGrid
              tiles={tiles}
              layout={layout}
              pinnedSocketId={pinnedSocketId}
              mirrorLocal={mirrorLocal}
              onTogglePin={(id) => setPinnedSocketId((cur) => (cur === id ? null : id))}
            />
          )}

          {/* Sign Language Quick Gesture Bridge */}
          {signLanguageMode && (
            <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 max-w-[94%] flex flex-wrap items-center justify-center gap-1.5 bg-[#1E252C]/95 border border-[#2D3743] rounded-2xl sm:rounded-full px-3 py-1.5 shadow-lg">
              <span className="text-[11px] font-semibold text-[#15E8D8] px-1.5">Sign Assist:</span>
              {['👋 Hello', '👍 Agree', '❓ Please repeat', '⏳ Slow down', '👏 Thank you'].map(
                (phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      socket.emit('send-transcript', { code, text: phrase, isFinal: true });
                      socket.emit('send-chat', { code, text: `[Sign] ${phrase}` });
                    }}
                    className="px-2.5 py-0.5 rounded-full bg-[#2D3743] hover:bg-[#15E8D8] text-xs text-white transition-colors"
                  >
                    {phrase}
                  </button>
                )
              )}
            </div>
          )}

          {/* Break Reminder Banner */}
          {breakAlertOpen && (
            <div className="absolute top-14 left-1/2 -translate-x-1/2 z-20 flex items-center gap-3 rounded-full bg-[#1E252C] border border-[#FDD663] px-4 py-2 text-xs text-[#E2E8F0] shadow-lg">
              <span>☕ Time for a quick break! Stretch and rest your eyes.</span>
              <button
                type="button"
                onClick={() => setBreakAlertOpen(false)}
                className="px-2.5 py-0.5 rounded-full bg-[#FDD663] text-[#161B21] font-semibold"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Floating Reactions */}
          <div className="pointer-events-none absolute bottom-6 left-8 flex items-end gap-3 z-20">
            {reactions.map((r) => (
              <div
                key={r.id}
                className="animate-reaction-float flex flex-col items-center"
              >
                <span className="text-3xl">{r.emoji}</span>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/65 text-white mt-0.5">
                  {r.senderName.split(' ')[0]}
                </span>
              </div>
            ))}
          </div>

          {/* Live Captions Bar */}
          {captionsOn && (
            <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 max-w-2xl w-[92%] z-20 flex justify-center">
              <div className="bg-[#161B21]/90 border border-[#2D3743] rounded-xl px-4 py-2.5 text-center shadow-lg">
                {liveCaption ? (
                  <p className="text-sm text-white leading-snug">
                    <span className="font-semibold text-[#15E8D8] mr-2">
                      {liveCaption.speaker}:
                    </span>
                    {liveCaption.text}
                  </p>
                ) : (
                  <p className="text-xs text-[#8A96A3]">
                    Live captions active — speak into your microphone to transcribe...
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Side Panel (Full-screen overlay on mobile, docked drawer on tablet/desktop) */}
        {activePanel && (
          <aside className="fixed inset-0 sm:static sm:inset-auto w-full sm:w-80 lg:w-[340px] rounded-none sm:rounded-2xl bg-[#1E252C] border-0 sm:border sm:border-[#2D3743] shadow-2xl overflow-hidden shrink-0 z-40 sm:z-30 animate-sheet-up sm:animate-panel-in pb-[env(safe-area-inset-bottom)] sm:pb-0 flex flex-col">
            {/* Integrated Segmented Tabs (Management · Chat · Participants) */}
            <div className="px-5 pt-4 pb-3 border-b border-[#262F3A] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-4">
                {(
                  [
                    { id: 'management', label: 'Management' },
                    { id: 'chat', label: 'Chat', badge: unreadChatCount },
                    { id: 'participants', label: 'Participants' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivePanel(tab.id)}
                    className={`relative text-xs font-semibold pb-1 transition-colors cursor-pointer ${
                      activePanel === tab.id
                        ? 'text-[#15E8D8] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:rounded-full after:bg-[#15E8D8]'
                        : 'text-[#8A96A3] hover:text-white'
                    }`}
                  >
                    {tab.label}
                    {'badge' in tab && tab.badge && tab.badge > 0 && activePanel !== 'chat' ? (
                      <span className="ml-1 inline-flex items-center justify-center min-w-[16px] h-4 px-1 rounded-full bg-[#15E8D8] text-[#0B1418] text-[10px]">
                        {tab.badge}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setActivePanel(null)}
                aria-label="Close panel"
                className="p-1 rounded-lg text-[#8A96A3] hover:bg-[#252E37] hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {activePanel === 'management' && (
              <ManagementPanel
                userId={profile.userId}
                isHost={self.isHost}
                participantCount={allParticipants.length}
                allowMic={permissions.allowMic}
                polls={polls}
                actionItems={actionItems}
                defaultAssignee={self.name}
                onCamControlAll={(videoOffTarget) =>
                  socket.emit('host-cam-control', {
                    code,
                    targetSocketId: 'all',
                    videoOff: videoOffTarget,
                  })
                }
                onMuteAll={() => handleSetAllowMic(false)}
                onToggleAllowMic={(allowed) => handleSetAllowMic(allowed)}
                onVotePoll={(pollId, optionId) =>
                  socket.emit('poll-vote', { code, pollId, optionId })
                }
                onCreatePoll={(question, kind, options) =>
                  socket.emit('poll-create', { code, question, kind, options })
                }
                onToggleActionItem={(itemId) =>
                  socket.emit('action-item-toggle', { code, itemId })
                }
                onAddActionItem={(task, assignee, deadline) =>
                  socket.emit('action-item-add', { code, task, assignee, deadline })
                }
                onOpenTool={(tool) => {
                  if (tool === 'whiteboard') {
                    setWhiteboardOpen(true);
                    return;
                  }
                  setActivePanel(tool);
                }}
              />
            )}

            {activePanel === 'info' && (
              <MeetingInfoPanel
                code={code}
                title={title}
                password={roomPassword}
                isHost={self.isHost}
                locked={locked}
                waitingRoomEnabled={waitingRoomEnabled}
                serverBaseUrl={getServerBaseUrl(activeServerUrl)}
                onUpdatePassword={(newPwd) =>
                  socket.emit('host-update-settings', { code, password: newPwd })
                }
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'participants' && (
              <ParticipantsPanel
                selfSocketId={self.socketId}
                isHost={self.isHost}
                participants={allParticipants}
                waitingRoom={waitingRoom}
                locked={locked}
                waitingRoomEnabled={waitingRoomEnabled}
                tempChatSeconds={tempChatSeconds}
                permissions={permissions}
                onAdmitWaiting={(target) =>
                  socket.emit('admit-waiting', { code, targetSocketId: target })
                }
                onDenyWaiting={(target) =>
                  socket.emit('deny-waiting', { code, targetSocketId: target })
                }
                onMutePeer={(target) => {
                  if (target === 'all') {
                    handleSetAllowMic(false);
                    return;
                  }
                  socket.emit('host-mute-peer', { code, targetSocketId: target });
                }}
                onUnmutePeer={(target, unmuteNow = false) => {
                  if (target === 'all') {
                    handleSetAllowMic(true);
                    return;
                  }
                  socket.emit('host-unmute-peer', {
                    code,
                    targetSocketId: target,
                    unmuteNow,
                  });
                }}
                onCamControl={(target, videoOffTarget) =>
                  socket.emit('host-cam-control', {
                    code,
                    targetSocketId: target,
                    videoOff: videoOffTarget,
                  })
                }
                onRemovePeer={(target) =>
                  socket.emit('host-remove-peer', { code, targetSocketId: target })
                }
                onPinPeer={(target) =>
                  setPinnedSocketId((cur) => (cur === target ? null : target))
                }
                onSendHandshake={(targetSocketId) =>
                  socket.emit('send-handshake', { code, targetSocketId })
                }
                onUpdateHostSettings={(patch) => {
                  if (patch.permissions && typeof patch.permissions.allowMic === 'boolean') {
                    handleSetAllowMic(patch.permissions.allowMic);
                    const { allowMic: _ignored, ...restPermissions } = patch.permissions;
                    const cleaned = {
                      ...patch,
                      permissions:
                        Object.keys(restPermissions).length > 0 ? restPermissions : undefined,
                    };
                    if (
                      cleaned.locked !== undefined ||
                      cleaned.waitingRoomEnabled !== undefined ||
                      cleaned.tempChatSeconds !== undefined ||
                      cleaned.permissions
                    ) {
                      socket.emit('host-update-settings', { code, ...cleaned });
                    }
                    return;
                  }
                  socket.emit('host-update-settings', { code, ...patch });
                }}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'chat' && (
              <ChatPanel
                messages={scopedChat}
                canChat={permissions.allowChat || self.isHost}
                tempChatSeconds={tempChatSeconds}
                onSendMessage={(text) => socket.emit('send-chat', { code, text })}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'activities' && (
              <ActivitiesPanel
                whiteboardOpen={whiteboardOpen}
                recordingActive={recording.active}
                onOpenWhiteboard={() => {
                  setWhiteboardOpen((o) => !o);
                  setActivePanel(null);
                }}
                onOpenBreakout={() => setActivePanel('breakout')}
                onOpenAISummary={() => setActivePanel('ai-summary')}
                onOpenPolls={() => setActivePanel('polls')}
                onOpenAttendance={() => setActivePanel('attendance')}
                onOpenFocus={() => setActivePanel('focus')}
                onOpenGames={() => setActivePanel('games')}
                onToggleRecording={() => void toggleRecording()}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'breakout' && (
              <BreakoutPanel
                isHost={self.isHost}
                selfSocketId={self.socketId}
                participants={allParticipants}
                breakout={breakout}
                onOpenRooms={(rooms: BreakoutRoom[], durationMinutes: number) =>
                  socket.emit('breakout-open', { code, rooms, durationMinutes })
                }
                onMoveParticipant={(targetSocketId, breakoutRoomId) =>
                  socket.emit('breakout-move-participant', {
                    code,
                    targetSocketId,
                    breakoutRoomId,
                  })
                }
                onBroadcast={(message) =>
                  socket.emit('breakout-broadcast', { code, message })
                }
                onCloseRooms={() => socket.emit('breakout-close', { code })}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'ai-summary' && (
              <AIHubPanel
                title={title}
                serverBaseUrl={getServerBaseUrl(activeServerUrl)}
                apiKey={profile.geminiApiKey}
                durationSeconds={Math.floor((Date.now() - joinedAtRef.current) / 1000)}
                transcript={transcript}
                chatMessages={chatMessages}
                autoNotes={autoNotes}
                actionItems={actionItems}
                attendance={attendance}
                topics={topics}
                participants={allParticipants}
                summary={aiSummary}
                generating={generatingSummary}
                captionsOn={captionsOn}
                captionLanguage={captionLanguage}
                onChangeCaptionLanguage={(lang) => {
                  setCaptionLanguage(lang);
                  onUpdateProfile({ ...profile, captionLanguage: lang });
                }}
                onToggleCaptions={() => setCaptionsOn((c) => !c)}
                onGenerateSummary={() => void generateSummaryNow()}
                onAddNote={(text) => socket.emit('note-add', { code, text })}
                onAddActionItem={(task, assignee, deadline) =>
                  socket.emit('action-item-add', { code, task, assignee, deadline })
                }
                onToggleActionItem={(itemId) =>
                  socket.emit('action-item-toggle', { code, itemId })
                }
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'polls' && (
              <PollsPanel
                userId={profile.userId}
                polls={polls}
                onCreatePoll={(question, kind, options) =>
                  socket.emit('poll-create', { code, question, kind, options })
                }
                onVote={(pollId, optionId) =>
                  socket.emit('poll-vote', { code, pollId, optionId })
                }
                onClosePoll={(pollId) => socket.emit('poll-close', { code, pollId })}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'attendance' && (
              <AttendancePanel
                attendance={attendance}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'focus' && (
              <FocusAndWellnessPanel
                topics={topics}
                onAddTopic={(topicTitle) =>
                  socket.emit('topic-add', { code, title: topicTitle })
                }
                onToggleTopic={(topicId) =>
                  socket.emit('topic-toggle', { code, topicId })
                }
                musicPreset={musicPreset}
                musicVolume={musicVolume}
                onChangeMusic={(preset, vol) => {
                  setMusicPreset(preset);
                  setMusicVolume(vol);
                  if (!ambientPlayerRef.current) {
                    ambientPlayerRef.current = new AmbientMusicPlayer();
                  }
                  if (preset === 'off') {
                    ambientPlayerRef.current.stop();
                  } else if (preset !== musicPreset) {
                    ambientPlayerRef.current.start(preset, vol);
                  } else {
                    ambientPlayerRef.current.setVolume(vol);
                  }
                }}
                breakMinutes={breakMinutes}
                onChangeBreakMinutes={(mins) => {
                  setBreakMinutes(mins);
                  onUpdateProfile({ ...profile, breakReminderMinutes: mins });
                }}
                moodConsent={moodConsent}
                myMood={myMood}
                moodSummary={moodSummary}
                onUpdateMood={(consented, mood) => {
                  setMoodConsent(consented);
                  setMyMood(mood);
                  onUpdateProfile({ ...profile, moodConsent: consented });
                  const engagement = mood === 'Tired' ? 45 : mood === 'Focused' ? 88 : 92;
                  socket.emit('mood-update', { code, consented, mood, engagement });
                }}
                signLanguageMode={signLanguageMode}
                onToggleSignLanguage={() => setSignLanguageMode((s) => !s)}
                participants={allParticipants}
                interpreterSocketId={interpreterSocketId}
                onSetInterpreter={(targetSocketId) => {
                  socket.emit('interpreter-set', { code, targetSocketId });
                  if (targetSocketId) setPinnedSocketId(targetSocketId);
                }}
                onClose={() => setActivePanel(null)}
              />
            )}

            {activePanel === 'games' && (
              <GamesPanel
                userId={profile.userId}
                gameState={gameState}
                onGameAction={(action) => socket.emit('game-action', { code, action })}
                onClose={() => setActivePanel(null)}
              />
            )}
          </aside>
        )}
      </div>

      {/* Consistent Bottom Toolbar */}
      <BottomToolbar
        code={code}
        isHost={self.isHost}
        muted={muted}
        micLocked={isMicLockedByHost}
        videoOff={videoOff}
        captionsOn={captionsOn}
        handRaised={handRaised}
        screenSharing={screenSharing}
        noiseSuppression={noiseSuppression}
        virtualBackground={virtualBg}
        whiteboardOpen={whiteboardOpen}
        recording={recording}
        layout={layout}
        participantCount={allParticipants.length}
        waitingCount={self.isHost ? waitingRoom.length : 0}
        unreadChatCount={unreadChatCount}
        activePanel={activePanel}
        activeBreakoutName={activeBreakoutName}
        onToggleMic={() => void toggleMic()}
        onToggleCam={toggleCam}
        onSwitchCamera={() => void handleSwitchCamera()}
        mirrorLocal={mirrorLocal}
        onToggleMirror={() => setMirrorLocal((m) => !m)}
        onToggleCaptions={() => setCaptionsOn((c) => !c)}
        onSendReaction={(emoji) => socket.emit('send-reaction', { code, emoji })}
        onSendHandshake={() => socket.emit('send-handshake', { code, targetSocketId: null })}
        onToggleHand={toggleHand}
        onToggleScreenShare={() => void toggleScreenShare()}
        onToggleNoiseSuppression={() => {
          const next = !noiseSuppression;
          setNoiseSuppression(next);
          onUpdateProfile({ ...profile, noiseSuppression: next });
        }}
        onChangeVirtualBackground={(mode) => void applyVirtualBackground(mode)}
        onToggleRecording={() => void toggleRecording()}
        onToggleWhiteboard={() => setWhiteboardOpen((o) => !o)}
        onChangeLayout={setLayout}
        onSelectPanel={setActivePanel}
        onLeaveCall={() => void cleanupAndExit()}
        onEndMeetingForAll={() => {
          if (!self.isHost) {
            void cleanupAndExit();
            return;
          }
          socket.emit('host-end-meeting', { code });
          void cleanupAndExit('You ended the meeting for everyone.');
        }}
      />
      </div>
    </div>
  );
};
