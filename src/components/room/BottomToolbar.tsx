import React, { useEffect, useRef, useState } from 'react';
import {
  Mic,
  MicOff,
  Lock,
  Video,
  VideoOff,
  Captions,
  Smile,
  Hand,
  MonitorUp,
  MoreVertical,
  PhoneOff,
  Info,
  Users,
  MessageSquare,
  LayoutGrid,
  ChevronUp,
  Disc,
  PenTool,
  Grid2X2,
  Sparkles,
  Wand2,
  Shield,
  SwitchCamera,
  FlipHorizontal2,
  Settings2,
} from 'lucide-react';
import { RecordingState, VideoLayoutMode, VirtualBackgroundMode } from '../../types/meetsphere';
import { formatDuration } from '../../utils/storage';

export type ActiveSidePanel =
  | null
  | 'management'
  | 'info'
  | 'participants'
  | 'chat'
  | 'activities'
  | 'breakout'
  | 'ai-summary'
  | 'polls'
  | 'attendance'
  | 'focus'
  | 'games';

interface BottomToolbarProps {
  code: string;
  isHost: boolean;
  muted: boolean;
  micLocked?: boolean;
  videoOff: boolean;
  captionsOn: boolean;
  handRaised: boolean;
  screenSharing: boolean;
  noiseSuppression: boolean;
  virtualBackground: VirtualBackgroundMode;
  whiteboardOpen: boolean;
  recording: RecordingState;
  layout: VideoLayoutMode;
  participantCount: number;
  waitingCount: number;
  unreadChatCount: number;
  activePanel: ActiveSidePanel;
  activeBreakoutName: string | null;
  onToggleMic: () => void;
  onToggleCam: () => void;
  onSwitchCamera: () => void;
  mirrorLocal: boolean;
  onToggleMirror: () => void;
  onToggleCaptions: () => void;
  onSendReaction: (emoji: string) => void;
  onSendHandshake: () => void;
  onToggleHand: () => void;
  onToggleScreenShare: () => void;
  onToggleNoiseSuppression: () => void;
  onChangeVirtualBackground: (mode: VirtualBackgroundMode) => void;
  onToggleRecording: () => void;
  onToggleWhiteboard: () => void;
  onChangeLayout: (layout: VideoLayoutMode) => void;
  onSelectPanel: (panel: ActiveSidePanel) => void;
  onLeaveCall: () => void;
  onEndMeetingForAll: () => void;
}

const REACTIONS = ['👍', '👏', '❤️', '😂', '🎉', '😮'];

const BG_MODES: { id: VirtualBackgroundMode; label: string }[] = [
  { id: 'none', label: 'No background' },
  { id: 'blur-light', label: 'Slight blur' },
  { id: 'blur-strong', label: 'Strong blur' },
  { id: 'studio-light', label: 'Light Studio' },
  { id: 'minimal-office', label: 'Minimal Office' },
  { id: 'deep-horizon', label: 'Evening Horizon' },
];

export const BottomToolbar: React.FC<BottomToolbarProps> = ({
  code,
  isHost,
  muted,
  micLocked = false,
  videoOff,
  captionsOn,
  handRaised,
  screenSharing,
  noiseSuppression,
  virtualBackground,
  whiteboardOpen,
  recording,
  layout,
  participantCount,
  waitingCount,
  unreadChatCount,
  activePanel,
  activeBreakoutName,
  onToggleMic,
  onToggleCam,
  onSwitchCamera,
  mirrorLocal,
  onToggleMirror,
  onToggleCaptions,
  onSendReaction,
  onSendHandshake,
  onToggleHand,
  onToggleScreenShare,
  onToggleNoiseSuppression,
  onChangeVirtualBackground,
  onToggleRecording,
  onToggleWhiteboard,
  onChangeLayout,
  onSelectPanel,
  onLeaveCall,
  onEndMeetingForAll,
}) => {
  const [clock, setClock] = useState(() =>
    new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
  );
  const [recElapsed, setRecElapsed] = useState(0);
  const [openMenu, setOpenMenu] = useState<
    null | 'mic' | 'cam' | 'reactions' | 'more' | 'leave'
  >(null);

  const toolbarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isHost && openMenu === 'leave') {
      setOpenMenu(null);
    }
  }, [isHost, openMenu]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setClock(new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    }, 15000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!isHost && openMenu === 'leave') {
      setOpenMenu(null);
    }
  }, [isHost, openMenu]);

  useEffect(() => {
    if (!recording.active || !recording.startedAt) {
      setRecElapsed(0);
      return;
    }
    const update = () =>
      setRecElapsed(Math.max(0, Math.floor((Date.now() - recording.startedAt!) / 1000)));
    update();
    const t = window.setInterval(update, 1000);
    return () => clearInterval(t);
  }, [recording.active, recording.startedAt]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const togglePanel = (panel: ActiveSidePanel) => {
    onSelectPanel(activePanel === panel ? null : panel);
  };

  return (
    <footer
      ref={toolbarRef}
      className="min-h-[72px] sm:h-20 px-2 sm:px-5 pb-[env(safe-area-inset-bottom)] bg-[#161B21] border-t border-[#262F3A] flex items-center justify-between gap-2 select-none relative z-30 shrink-0"
    >
      {/* Left: Tools quick trigger + Time & Breakout */}
      <div className="hidden md:flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={() => togglePanel('activities')}
          aria-label="Tools and activities"
          title="Tools, Whiteboard, Breakout, AI & Games"
          className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
            activePanel === 'activities' ||
            activePanel === 'breakout' ||
            activePanel === 'ai-summary' ||
            activePanel === 'focus' ||
            activePanel === 'games'
              ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
              : 'text-white hover:bg-[#1E252C]'
          }`}
        >
          <LayoutGrid className="w-4 h-4 text-[#15E8D8]" />
          Tools
        </button>

        <span className="text-[#2D3743]">|</span>
        <span className="text-xs font-medium text-[#8A96A3]">{clock}</span>

        {activeBreakoutName && (
          <span className="px-2.5 py-0.5 rounded-full bg-[#15E8D8]/15 text-[#15E8D8] text-xs font-medium">
            {activeBreakoutName}
          </span>
        )}
        {recording.active && (
          <button
            type="button"
            onClick={onToggleRecording}
            title="Click to stop recording"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#2E1F24] border border-[#FF5A5F]/40 text-[#FF8A8E] text-xs font-medium"
          >
            <span className="w-2 h-2 rounded-full bg-[#FF5A5F] animate-pulse" />
            REC {formatDuration(recElapsed)}
          </button>
        )}
      </div>

      {/* Mobile Bottom Control Bar (< sm): clean 5-button layout */}
      <div className="flex sm:hidden w-full items-center justify-around gap-2 px-1">
        {/* Leave Call */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              if (isHost && participantCount > 1) {
                setOpenMenu((m) => (m === 'leave' ? null : 'leave'));
              } else {
                onLeaveCall();
              }
            }}
            aria-label="Leave meeting"
            className="w-12 h-12 rounded-2xl bg-[#FF5A5F] hover:bg-[#EB484E] active:scale-95 text-white flex items-center justify-center transition-all shadow-sm cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
          </button>
          {openMenu === 'leave' && isHost && (
            <div className="fixed left-3 bottom-20 w-52 rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl p-1.5 text-sm z-50 animate-popover-up">
              <button
                type="button"
                onClick={onLeaveCall}
                className="w-full text-left px-3 py-2.5 rounded-xl text-white hover:bg-[#252E37]"
              >
                Leave call
              </button>
              <button
                type="button"
                onClick={onEndMeetingForAll}
                className="w-full text-left px-3 py-2.5 rounded-xl text-[#FF8A8E] hover:bg-[#FF5A5F]/15 font-medium"
              >
                End meeting for all
              </button>
            </div>
          )}
        </div>

        {/* Camera */}
        <button
          type="button"
          onClick={onToggleCam}
          aria-label={videoOff ? 'Turn on camera' : 'Turn off camera'}
          className={`w-12 h-12 rounded-2xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
            videoOff
              ? 'bg-white border-white text-[#161B21]'
              : 'bg-[#232A32] border-[#2D3743] text-white'
          }`}
        >
          {videoOff ? <VideoOff className="w-5 h-5" /> : <Video className="w-5 h-5" />}
        </button>

        {/* Microphone */}
        <button
          type="button"
          onClick={onToggleMic}
          aria-label={
            muted && micLocked
              ? 'Microphone locked by host'
              : muted
                ? 'Turn on microphone'
                : 'Turn off microphone'
          }
          title={muted && micLocked ? 'Microphone locked by host' : undefined}
          className={`relative w-12 h-12 rounded-2xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
            muted && micLocked
              ? 'bg-[#FF5A5F]/20 border-[#FF5A5F] text-[#FF8A8E]'
              : muted
                ? 'bg-white border-white text-[#161B21]'
                : 'bg-[#232A32] border-[#2D3743] text-white'
          }`}
        >
          {muted ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
          {muted && micLocked && (
            <Lock className="w-3 h-3 absolute top-1.5 right-1.5 text-[#FF8A8E]" />
          )}
        </button>

        {/* Raise Hand */}
        <button
          type="button"
          onClick={onToggleHand}
          aria-label={handRaised ? 'Lower hand' : 'Raise hand'}
          className={`w-12 h-12 rounded-2xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
            handRaised
              ? 'bg-[#FDD663] border-[#FDD663] text-[#161B21]'
              : 'bg-[#232A32] border-[#2D3743] text-white'
          }`}
        >
          <Hand className="w-5 h-5" />
        </button>

        {/* More Options (opens Square-Tile Bottom Sheet on mobile) */}
        <button
          type="button"
          onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
          aria-label="More meeting controls"
          className={`relative w-12 h-12 rounded-2xl border flex items-center justify-center active:scale-95 transition-all cursor-pointer ${
            openMenu === 'more'
              ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418]'
              : 'bg-[#232A32] border-[#2D3743] text-white'
          }`}
        >
          <MoreVertical className="w-5 h-5" />
          {unreadChatCount > 0 && (
            <span className="absolute top-2 right-2 w-2 h-2 rounded-full bg-[#15E8D8]" />
          )}
        </button>
      </div>

      {/* Mobile Square-Tile Bottom Sheet (< sm) */}
      {openMenu === 'more' && (
        <div
          className="sm:hidden fixed inset-0 z-50 flex items-end bg-black/60 backdrop-blur-[1px]"
          onClick={() => setOpenMenu(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-h-[82dvh] overflow-y-auto rounded-t-3xl bg-[#1E252C] border-t border-[#2D3743] px-4 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-2xl space-y-4 animate-sheet-up"
          >
            <div className="w-10 h-1 rounded-full bg-[#3D4A59] mx-auto" />

            {/* Quick Reaction Strip */}
            <div className="flex items-center justify-between gap-1 rounded-2xl bg-[#161B21] border border-[#2D3743] px-2.5 py-2 overflow-x-auto">
              {REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onSendReaction(emoji);
                    setOpenMenu(null);
                  }}
                  className="w-9 h-9 rounded-xl hover:bg-[#252E37] active:scale-90 text-lg flex items-center justify-center shrink-0 transition-transform"
                >
                  {emoji}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  onSendHandshake();
                  setOpenMenu(null);
                }}
                className="px-2.5 h-9 rounded-xl bg-[#232A32] border border-[#2D3743] text-xs font-medium text-white shrink-0"
              >
                🤝 Shake
              </button>
            </div>

            {/* Square Control Grid (matches mobile reference square tiles) */}
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  togglePanel('chat');
                  setOpenMenu(null);
                }}
                className={`relative aspect-square rounded-2xl border flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all ${
                  activePanel === 'chat'
                    ? 'bg-[#15E8D8]/15 border-[#15E8D8] text-[#15E8D8]'
                    : 'bg-[#161B21] border-[#2D3743] text-white'
                }`}
              >
                <MessageSquare className="w-6 h-6" />
                <span className="text-[11px] font-medium leading-tight">In-call messages</span>
                {unreadChatCount > 0 && (
                  <span className="absolute top-2 right-2 min-w-[18px] h-[18px] px-1 rounded-full bg-[#15E8D8] text-[#0B1418] text-[10px] font-bold flex items-center justify-center">
                    {unreadChatCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleScreenShare();
                  setOpenMenu(null);
                }}
                className={`aspect-square rounded-2xl border flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all ${
                  screenSharing
                    ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418] font-semibold'
                    : 'bg-[#161B21] border-[#2D3743] text-white'
                }`}
              >
                <MonitorUp className="w-6 h-6" />
                <span className="text-[11px] font-medium leading-tight">
                  {screenSharing ? 'Stop share' : 'Share screen'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleCaptions();
                  setOpenMenu(null);
                }}
                className={`aspect-square rounded-2xl border flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all ${
                  captionsOn
                    ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418] font-semibold'
                    : 'bg-[#161B21] border-[#2D3743] text-white'
                }`}
              >
                <Captions className="w-6 h-6" />
                <span className="text-[11px] font-medium leading-tight">
                  {captionsOn ? 'Hide captions' : 'Show captions'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSwitchCamera();
                  setOpenMenu(null);
                }}
                className="aspect-square rounded-2xl border border-[#2D3743] bg-[#161B21] text-white flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all"
              >
                <SwitchCamera className="w-6 h-6 text-[#15E8D8]" />
                <span className="text-[11px] font-medium leading-tight">Flip camera</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  togglePanel('management');
                  setOpenMenu(null);
                }}
                className={`aspect-square rounded-2xl border flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all ${
                  activePanel === 'management'
                    ? 'bg-[#15E8D8]/15 border-[#15E8D8] text-[#15E8D8]'
                    : 'bg-[#161B21] border-[#2D3743] text-white'
                }`}
              >
                <LayoutGrid className="w-6 h-6 text-[#15E8D8]" />
                <span className="text-[11px] font-medium leading-tight">Poll &amp; To Do</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleWhiteboard();
                  setOpenMenu(null);
                }}
                className={`aspect-square rounded-2xl border flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all ${
                  whiteboardOpen
                    ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418] font-semibold'
                    : 'bg-[#161B21] border-[#2D3743] text-white'
                }`}
              >
                <PenTool className="w-6 h-6" />
                <span className="text-[11px] font-medium leading-tight">Whiteboard</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleRecording();
                  setOpenMenu(null);
                }}
                className={`aspect-square rounded-2xl border flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all ${
                  recording.active
                    ? 'bg-[#FF5A5F]/20 border-[#FF5A5F] text-[#FF8A8E]'
                    : 'bg-[#161B21] border-[#2D3743] text-white'
                }`}
              >
                <Disc className="w-6 h-6" />
                <span className="text-[11px] font-medium leading-tight">
                  {recording.active ? 'Stop REC' : 'Record'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectPanel('activities');
                  setOpenMenu(null);
                }}
                className="aspect-square rounded-2xl border border-[#2D3743] bg-[#161B21] text-white flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all"
              >
                <Sparkles className="w-6 h-6 text-[#15E8D8]" />
                <span className="text-[11px] font-medium leading-tight">AI &amp; Tools</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSelectPanel(isHost ? 'participants' : 'info');
                  setOpenMenu(null);
                }}
                className="aspect-square rounded-2xl border border-[#2D3743] bg-[#161B21] text-white flex flex-col items-center justify-center gap-2 p-2 text-center active:scale-95 transition-all"
              >
                {isHost ? <Shield className="w-6 h-6 text-[#15E8D8]" /> : <Settings2 className="w-6 h-6 text-[#15E8D8]" />}
                <span className="text-[11px] font-medium leading-tight">
                  {isHost ? 'Host controls' : 'Settings & Info'}
                </span>
              </button>
            </div>

            {/* Secondary Audio/Video Toggles */}
            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  onToggleMirror();
                  setOpenMenu(null);
                }}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#161B21] border border-[#2D3743] text-xs text-white"
              >
                <span className="inline-flex items-center gap-2">
                  <FlipHorizontal2 className="w-4 h-4 text-[#15E8D8]" />
                  Mirror
                </span>
                <span className="text-[#15E8D8] font-semibold">{mirrorLocal ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleNoiseSuppression();
                  setOpenMenu(null);
                }}
                className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#161B21] border border-[#2D3743] text-xs text-white"
              >
                <span className="inline-flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-[#15E8D8]" />
                  Noise filter
                </span>
                <span className="text-[#15E8D8] font-semibold">{noiseSuppression ? 'On' : 'Off'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Center: Studio Squircle Meeting Controls (Tablet / Desktop sm+) */}
      <div className="hidden sm:flex items-center gap-1.5 sm:gap-2.5 mx-auto">
        {/* Mic + Chevron */}
        <div className="relative flex items-center">
          <div
            className={`flex items-center rounded-2xl border transition-colors ${
              muted && micLocked
                ? 'bg-[#FF5A5F]/20 border-[#FF5A5F] text-[#FF8A8E]'
                : muted
                  ? 'bg-[#FF5A5F] border-[#FF5A5F]'
                  : 'bg-[#232A32] border-[#2D3743]'
            }`}
          >
            <button
              type="button"
              onClick={onToggleMic}
              aria-label={
                muted && micLocked
                  ? 'Microphone locked by host'
                  : muted
                    ? 'Turn on microphone'
                    : 'Turn off microphone'
              }
              title={
                muted && micLocked
                  ? 'Microphone locked by host — wait for host to enable "Allow others to unmute"'
                  : muted
                    ? 'Turn on microphone'
                    : 'Turn off microphone'
              }
              className={`relative h-10 w-10 sm:h-11 sm:w-11 rounded-2xl sm:rounded-r-none sm:rounded-l-2xl flex items-center justify-center hover:bg-white/10 active:scale-95 transition-all duration-150 ${
                muted && micLocked ? 'text-[#FF8A8E] cursor-not-allowed' : 'text-white cursor-pointer'
              }`}
            >
              {muted ? <MicOff className="w-[18px] h-[18px]" /> : <Mic className="w-[18px] h-[18px]" />}
              {muted && micLocked && (
                <Lock className="w-2.5 h-2.5 absolute top-1.5 right-1.5 text-[#FF8A8E]" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'mic' ? null : 'mic'))}
              aria-label="Audio options"
              className="hidden sm:flex items-center h-11 pr-2.5 pl-1 rounded-r-2xl text-white/80 hover:bg-white/10 transition-colors"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>

          {openMenu === 'mic' && (
            <div className="absolute bottom-14 left-0 w-60 rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl p-2 text-sm text-white animate-popover-up">
              <button
                type="button"
                onClick={() => {
                  onToggleNoiseSuppression();
                  setOpenMenu(null);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-[#252E37]"
              >
                <span className="inline-flex items-center gap-2">
                  <Wand2 className="w-4 h-4 text-[#15E8D8]" />
                  Noise suppression
                </span>
                <span className="text-xs font-semibold text-[#15E8D8]">
                  {noiseSuppression ? 'On' : 'Off'}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Camera + Chevron */}
        <div className="relative flex items-center">
          <div
            className={`flex items-center rounded-2xl border transition-colors ${
              videoOff
                ? 'bg-[#FF5A5F] border-[#FF5A5F]'
                : 'bg-[#232A32] border-[#2D3743]'
            }`}
          >
            <button
              type="button"
              onClick={onToggleCam}
              aria-label={videoOff ? 'Turn on camera' : 'Turn off camera'}
              title={videoOff ? 'Turn on camera' : 'Turn off camera'}
              className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl sm:rounded-r-none sm:rounded-l-2xl flex items-center justify-center text-white hover:bg-white/10 active:scale-95 transition-all duration-150 cursor-pointer"
            >
              {videoOff ? <VideoOff className="w-[18px] h-[18px]" /> : <Video className="w-[18px] h-[18px]" />}
            </button>
            <button
              type="button"
              onClick={() => setOpenMenu((m) => (m === 'cam' ? null : 'cam'))}
              aria-label="Video background options"
              className="hidden sm:flex items-center h-11 pr-2.5 pl-1 rounded-r-2xl text-white/80 hover:bg-white/10 transition-colors"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
          </div>

          {openMenu === 'cam' && (
            <div className="absolute bottom-14 left-0 w-56 rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl p-1.5 text-sm text-white z-40 animate-popover-up">
              <button
                type="button"
                onClick={() => {
                  onSwitchCamera();
                  setOpenMenu(null);
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#252E37] text-white"
              >
                <SwitchCamera className="w-4 h-4 text-[#15E8D8]" />
                Flip / Switch camera
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleMirror();
                  setOpenMenu(null);
                }}
                className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium hover:bg-[#252E37] text-white"
              >
                <span className="inline-flex items-center gap-2">
                  <FlipHorizontal2 className="w-4 h-4 text-[#15E8D8]" />
                  Mirror camera
                </span>
                <span className="text-[11px] font-semibold text-[#15E8D8]">{mirrorLocal ? 'On' : 'Off'}</span>
              </button>
              <div className="my-1 border-t border-[#2D3743]" />
              <p className="px-3 py-1.5 text-[11px] uppercase tracking-wider text-[#8A96A3] font-semibold">
                Virtual background
              </p>
              {BG_MODES.map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => {
                    onChangeVirtualBackground(mode.id);
                    setOpenMenu(null);
                  }}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs font-medium transition-colors ${
                    virtualBackground === mode.id
                      ? 'bg-[#15E8D8] text-[#0B1418] font-semibold'
                      : 'hover:bg-[#252E37] text-white'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Prominent Coral-Red Squircle Leave Call (Centerpiece like reference) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              if (isHost && participantCount > 1) {
                setOpenMenu((m) => (m === 'leave' ? null : 'leave'));
              } else {
                onLeaveCall();
              }
            }}
            aria-label="Leave meeting"
            title="Leave meeting"
            className="h-10 sm:h-11 px-4 sm:px-5 rounded-2xl bg-[#FF5A5F] hover:bg-[#EB484E] active:scale-95 text-white flex items-center justify-center transition-all duration-150 shadow-sm cursor-pointer"
          >
            <PhoneOff className="w-5 h-5" />
          </button>

          {openMenu === 'leave' && isHost && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 w-52 rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl p-1.5 text-sm animate-popover-up">
              <button
                type="button"
                onClick={onLeaveCall}
                className="w-full text-left px-3 py-2 rounded-xl text-white hover:bg-[#252E37]"
              >
                Leave call
              </button>
              <button
                type="button"
                onClick={onEndMeetingForAll}
                className="w-full text-left px-3 py-2 rounded-xl text-[#FF8A8E] hover:bg-[#FF5A5F]/15 font-medium"
              >
                End meeting for all
              </button>
            </div>
          )}
        </div>

        {/* Captions */}
        <button
          type="button"
          onClick={onToggleCaptions}
          aria-label="Toggle live captions"
          title="Captions & live transcription"
          className={`h-10 w-10 sm:h-11 sm:w-11 rounded-2xl border flex items-center justify-center active:scale-95 transition-all duration-150 cursor-pointer ${
            captionsOn
              ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418]'
              : 'bg-[#232A32] border-[#2D3743] text-white hover:bg-[#2C3540]'
          }`}
        >
          <Captions className="w-[18px] h-[18px]" />
        </button>

        {/* Reactions */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'reactions' ? null : 'reactions'))}
            aria-label="Send a reaction"
            title="Send a reaction"
            className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-[#232A32] border border-[#2D3743] text-white hover:bg-[#2C3540] active:scale-95 flex items-center justify-center transition-all duration-150 cursor-pointer"
          >
            <Smile className="w-[18px] h-[18px]" />
          </button>

          {openMenu === 'reactions' && (
            <div className="fixed left-1/2 -translate-x-1/2 bottom-20 sm:absolute sm:bottom-14 max-w-[calc(100vw-24px)] overflow-x-auto flex items-center gap-1 rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl px-2.5 py-1.5 z-40 animate-popover-up">
              {REACTIONS.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => {
                    onSendReaction(emoji);
                    setOpenMenu(null);
                  }}
                  className="w-9 h-9 rounded-xl hover:bg-[#252E37] text-lg flex items-center justify-center transition-transform hover:scale-110"
                >
                  {emoji}
                </button>
              ))}
              <div className="h-5 w-px bg-[#2D3743] mx-0.5" />
              <button
                type="button"
                title="Send virtual handshake"
                onClick={() => {
                  onSendHandshake();
                  setOpenMenu(null);
                }}
                className="px-2.5 h-9 rounded-xl hover:bg-[#252E37] text-xs font-medium text-white inline-flex items-center gap-1"
              >
                🤝 Shake
              </button>
            </div>
          )}
        </div>

        {/* Screen Share (shown inline on sm+, in More menu on narrow phones) */}
        <button
          type="button"
          onClick={onToggleScreenShare}
          aria-label={screenSharing ? 'Stop presenting' : 'Present screen'}
          title={screenSharing ? 'Stop presenting' : 'Present screen'}
          className={`hidden sm:flex h-11 w-11 rounded-2xl border items-center justify-center active:scale-95 transition-all duration-150 cursor-pointer ${
            screenSharing
              ? 'bg-[#15E8D8] border-[#15E8D8] text-[#0B1418]'
              : 'bg-[#232A32] border-[#2D3743] text-white hover:bg-[#2C3540]'
          }`}
        >
          <MonitorUp className="w-[18px] h-[18px]" />
        </button>

        {/* Raise Hand */}
        <button
          type="button"
          onClick={onToggleHand}
          aria-label={handRaised ? 'Lower hand' : 'Raise hand'}
          title={handRaised ? 'Lower hand' : 'Raise hand'}
          className={`h-10 w-10 sm:h-11 sm:w-11 rounded-2xl border flex items-center justify-center active:scale-95 transition-all duration-150 cursor-pointer ${
            handRaised
              ? 'bg-[#FDD663] border-[#FDD663] text-[#161B21]'
              : 'bg-[#232A32] border-[#2D3743] text-white hover:bg-[#2C3540]'
          }`}
        >
          <Hand className="w-[18px] h-[18px]" />
        </button>

        {/* More / Settings Options */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'more' ? null : 'more'))}
            aria-label="More options and settings"
            title="More options & settings"
            className="h-10 w-10 sm:h-11 sm:w-11 rounded-2xl bg-[#232A32] border border-[#2D3743] text-white hover:bg-[#2C3540] active:scale-95 flex items-center justify-center transition-all duration-150 cursor-pointer"
          >
            <Settings2 className="w-[18px] h-[18px] hidden sm:block" />
            <MoreVertical className="w-[18px] h-[18px] sm:hidden" />
          </button>

          {openMenu === 'more' && (
            <div className="hidden sm:block fixed right-3 bottom-20 sm:absolute sm:bottom-14 sm:right-0 w-64 max-w-[calc(100vw-24px)] max-h-[70dvh] overflow-y-auto rounded-2xl bg-[#1E252C] border border-[#2D3743] shadow-2xl py-2 text-sm text-white z-40 animate-popover-up">
              <button
                type="button"
                onClick={() => {
                  onSwitchCamera();
                  setOpenMenu(null);
                }}
                className="sm:hidden w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
              >
                <SwitchCamera className="w-4 h-4 text-[#15E8D8]" />
                Flip / Switch camera
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleMirror();
                  setOpenMenu(null);
                }}
                className="sm:hidden w-full flex items-center justify-between px-4 py-2.5 hover:bg-[#252E37] text-left"
              >
                <span className="inline-flex items-center gap-3">
                  <FlipHorizontal2 className="w-4 h-4 text-[#15E8D8]" />
                  Mirror camera
                </span>
                <span className="text-xs text-[#15E8D8]">{mirrorLocal ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleScreenShare();
                  setOpenMenu(null);
                }}
                className="sm:hidden w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
              >
                <MonitorUp className="w-4 h-4 text-[#15E8D8]" />
                {screenSharing ? 'Stop presenting' : 'Present screen'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleNoiseSuppression();
                  setOpenMenu(null);
                }}
                className="sm:hidden w-full flex items-center justify-between px-4 py-2.5 hover:bg-[#252E37] text-left"
              >
                <span className="inline-flex items-center gap-3">
                  <Wand2 className="w-4 h-4 text-[#15E8D8]" />
                  Noise suppression
                </span>
                <span className="text-xs text-[#15E8D8]">{noiseSuppression ? 'On' : 'Off'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleRecording();
                  setOpenMenu(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
              >
                <Disc className={`w-4 h-4 ${recording.active ? 'text-[#FF5A5F]' : 'text-[#8A96A3]'}`} />
                {recording.active ? 'Stop recording' : 'Record meeting'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onToggleWhiteboard();
                  setOpenMenu(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
              >
                <PenTool className="w-4 h-4 text-[#15E8D8]" />
                {whiteboardOpen ? 'Close whiteboard' : 'Open whiteboard'}
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectPanel('breakout');
                  setOpenMenu(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
              >
                <Grid2X2 className="w-4 h-4 text-[#8A96A3]" />
                Breakout rooms
              </button>
              <button
                type="button"
                onClick={() => {
                  onSelectPanel('ai-summary');
                  setOpenMenu(null);
                }}
                className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
              >
                <Sparkles className="w-4 h-4 text-[#15E8D8]" />
                AI summary &amp; transcript
              </button>

              {isHost && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectPanel('participants');
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
                >
                  <Shield className="w-4 h-4 text-[#8A96A3]" />
                  Host controls
                </button>
              )}

              <div className="sm:hidden">
                <div className="my-1.5 border-t border-[#2D3743]" />
                <button
                  type="button"
                  onClick={() => {
                    togglePanel('management');
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
                >
                  <LayoutGrid className="w-4 h-4 text-[#15E8D8]" />
                  Management (Poll &amp; To Do)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    togglePanel('participants');
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-[#252E37] text-left"
                >
                  <span className="inline-flex items-center gap-3">
                    <Users className="w-4 h-4 text-[#8A96A3]" />
                    Participants
                  </span>
                  <span className="text-xs text-[#8A96A3]">{participantCount}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    togglePanel('chat');
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-[#252E37] text-left"
                >
                  <span className="inline-flex items-center gap-3">
                    <MessageSquare className="w-4 h-4 text-[#8A96A3]" />
                    Chat
                  </span>
                  {unreadChatCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#15E8D8] text-[#0B1418] text-[10px] font-semibold">
                      {unreadChatCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    togglePanel('info');
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
                >
                  <Info className="w-4 h-4 text-[#8A96A3]" />
                  Meeting details
                </button>
                <button
                  type="button"
                  onClick={() => {
                    togglePanel('activities');
                    setOpenMenu(null);
                  }}
                  className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-[#252E37] text-left"
                >
                  <LayoutGrid className="w-4 h-4 text-[#15E8D8]" />
                  Activities, Polls &amp; AI
                </button>
              </div>

              <div className="my-1.5 border-t border-[#2D3743]" />
              <p className="px-4 py-1 text-[11px] uppercase tracking-wider text-[#8A96A3]">
                Change layout
              </p>
              <div className="px-3 py-1 grid grid-cols-3 gap-1">
                {(['auto', 'grid', 'spotlight'] as VideoLayoutMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      onChangeLayout(mode);
                      setOpenMenu(null);
                    }}
                    className={`py-1.5 rounded-lg text-xs capitalize font-medium ${
                      layout === mode
                        ? 'bg-[#15E8D8] text-[#0B1418] font-semibold'
                        : 'bg-[#252E37] text-white hover:bg-[#2D3743]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right: Info, Participants, Chat, Management Drawer */}
      <div className="hidden sm:flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => togglePanel('info')}
          aria-label="Meeting details"
          title="Meeting details"
          className={`h-10 w-10 rounded-xl flex items-center justify-center transition-colors ${
            activePanel === 'info' ? 'bg-[#15E8D8]/15 text-[#15E8D8]' : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
          }`}
        >
          <Info className="w-[18px] h-[18px]" />
        </button>

        <button
          type="button"
          onClick={() => togglePanel('participants')}
          aria-label="Show everyone"
          title="Participants & Host controls"
          className={`relative h-10 px-2.5 rounded-xl flex items-center gap-1.5 transition-colors ${
            activePanel === 'participants'
              ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
              : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
          }`}
        >
          <Users className="w-[18px] h-[18px]" />
          <span className="text-xs font-medium">{participantCount}</span>
          {waitingCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full bg-[#15E8D8] ring-2 ring-[#161B21]" />
          )}
        </button>

        <button
          type="button"
          onClick={() => togglePanel('chat')}
          aria-label="Chat with everyone"
          title="In-call messages"
          className={`relative h-10 w-10 rounded-xl flex items-center justify-center transition-colors ${
            activePanel === 'chat' ? 'bg-[#15E8D8]/15 text-[#15E8D8]' : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
          }`}
        >
          <MessageSquare className="w-[18px] h-[18px]" />
          {unreadChatCount > 0 && activePanel !== 'chat' && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#15E8D8] text-[#0B1418] text-[10px] font-bold flex items-center justify-center">
              {unreadChatCount > 9 ? '9+' : unreadChatCount}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => togglePanel('management')}
          aria-label="Management panel"
          title="Management (Poll, To Do & Tools)"
          className={`h-10 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold transition-colors ${
            activePanel === 'management'
              ? 'bg-[#15E8D8]/15 text-[#15E8D8]'
              : 'text-[#8A96A3] hover:bg-[#1E252C] hover:text-white'
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span className="hidden lg:inline">Management</span>
        </button>
      </div>
    </footer>
  );
};
