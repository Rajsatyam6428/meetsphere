import React, { useEffect, useRef } from 'react';
import { MicOff, Hand, Pin, PinOff, MonitorUp, Crown } from 'lucide-react';
import { Participant, VideoLayoutMode } from '../../types/meetsphere';
import { getInitials } from '../../utils/storage';

interface TileData {
  participant: Participant;
  stream: MediaStream | null;
  isLocal: boolean;
  isScreenShare?: boolean;
}

interface VideoGridProps {
  tiles: TileData[];
  layout: VideoLayoutMode;
  pinnedSocketId: string | null;
  mirrorLocal?: boolean;
  onTogglePin: (socketId: string) => void;
}

const VideoTile: React.FC<{
  tile: TileData;
  isPinned: boolean;
  compact?: boolean;
  mirrorLocal?: boolean;
  onTogglePin: (socketId: string) => void;
}> = ({ tile, isPinned, compact = false, mirrorLocal = true, onTogglePin }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const lastVideoTrackIdRef = useRef<string | null>(null);
  const lastAudioTrackIdRef = useRef<string | null>(null);
  const { participant, stream, isLocal, isScreenShare } = tile;

  const liveVideoTrack =
    stream?.getVideoTracks().find((t) => t.readyState === 'live') || null;
  const liveAudioTrack =
    stream?.getAudioTracks().find((t) => t.readyState === 'live') || null;
  const hasLiveVideo =
    Boolean(liveVideoTrack) && (!participant.videoOff || Boolean(isScreenShare));

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (liveVideoTrack && hasLiveVideo) {
      if (lastVideoTrackIdRef.current !== liveVideoTrack.id || !el.srcObject) {
        el.srcObject = new MediaStream([liveVideoTrack]);
        lastVideoTrackIdRef.current = liveVideoTrack.id;
      }
      void el.play().catch(() => {});
    } else {
      el.srcObject = null;
      lastVideoTrackIdRef.current = null;
    }
  }, [liveVideoTrack, hasLiveVideo]);

  // Stabilize audio attachment by track ID so video/screen changes never interrupt or buffer audio
  useEffect(() => {
    const el = audioRef.current;
    if (!el || isLocal || isScreenShare) return;
    if (!liveAudioTrack) {
      el.srcObject = null;
      lastAudioTrackIdRef.current = null;
      return;
    }
    if (lastAudioTrackIdRef.current !== liveAudioTrack.id || !el.srcObject) {
      el.srcObject = new MediaStream([liveAudioTrack]);
      lastAudioTrackIdRef.current = liveAudioTrack.id;
    }
    const tryPlay = () => {
      void el.play().catch(() => {});
    };
    tryPlay();
    window.addEventListener('pointerdown', tryPlay, { once: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', tryPlay);
    };
  }, [liveAudioTrack, isLocal, isScreenShare]);

  return (
    <div
      className={`group relative rounded-2xl overflow-hidden bg-[#1E252C] transition-all duration-200 flex items-center justify-center ${
        participant.activeSpeaker && !participant.muted
          ? 'border-2 border-[#15E8D8]'
          : 'border border-[#2A333D]'
      } ${compact ? 'h-24 sm:h-32 lg:h-36' : 'w-full h-full min-h-[130px] sm:min-h-[180px]'}`}
    >
      {!isLocal && !isScreenShare && (
        <audio ref={audioRef} autoPlay playsInline className="hidden" />
      )}
      {hasLiveVideo ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`w-full h-full ${
            isScreenShare ? 'object-contain bg-[#11151A]' : 'object-cover'
          } ${isLocal && !isScreenShare && mirrorLocal ? '-scale-x-100' : ''}`}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 p-4">
          <div
            style={{ backgroundColor: participant.avatarColor }}
            className={`${
              compact ? 'w-12 h-12 text-base' : 'w-20 h-20 text-2xl'
            } rounded-full flex items-center justify-center text-white font-semibold shadow-sm ring-2 ring-white/10`}
          >
            {getInitials(participant.name)}
          </div>
        </div>
      )}

      {/* Top-left muted badge (like clean studio card) */}
      {participant.muted && (
        <span
          title="Muted"
          className="absolute top-3 left-3 w-8 h-8 rounded-xl bg-[#161B21]/75 backdrop-blur-sm border border-white/10 text-white/90 flex items-center justify-center"
        >
          <MicOff className="w-3.5 h-3.5" />
        </span>
      )}

      {/* Top-right pin & hand indicators */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5">
        {participant.handRaised && (
          <span
            title="Hand raised"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FDD663] text-[#161B21] text-xs font-semibold shadow-sm"
          >
            <Hand className="w-3.5 h-3.5" />
          </span>
        )}
        <button
          type="button"
          onClick={() => onTogglePin(participant.socketId)}
          title={isPinned ? 'Unpin tile' : 'Pin tile'}
          className="opacity-0 group-hover:opacity-100 focus:opacity-100 w-8 h-8 rounded-xl bg-[#161B21]/80 backdrop-blur-sm border border-white/10 text-white flex items-center justify-center hover:bg-[#252E37] transition-opacity"
        >
          {isPinned ? <PinOff className="w-3.5 h-3.5 text-[#15E8D8]" /> : <Pin className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Bottom-right frosted participant name badge */}
      <div className="absolute bottom-3 right-3 max-w-[82%] flex items-center gap-1.5 bg-[#161B21]/75 backdrop-blur-sm border border-white/10 px-3 py-1 rounded-lg text-xs text-white font-medium">
        {isScreenShare && <MonitorUp className="w-3.5 h-3.5 text-[#15E8D8] shrink-0" />}
        {participant.isHost && (
          <Crown className="w-3 h-3 text-[#15E8D8] shrink-0" aria-label="Host" />
        )}
        <span className="truncate">
          {isScreenShare
            ? `${participant.name} • Screen`
            : isLocal
              ? 'You'
              : participant.name}
        </span>
      </div>
    </div>
  );
};

export const VideoGrid: React.FC<VideoGridProps> = ({
  tiles,
  layout,
  pinnedSocketId,
  mirrorLocal = true,
  onTogglePin,
}) => {
  const screenTile = tiles.find((t) => t.isScreenShare);
  const pinnedTile = pinnedSocketId
    ? tiles.find((t) => t.participant.socketId === pinnedSocketId)
    : undefined;

  const primaryStageTile =
    layout === 'grid'
      ? null
      : screenTile || pinnedTile || (layout === 'spotlight' ? tiles[0] : null);

  if (primaryStageTile && tiles.length > 1) {
    const stripTiles = tiles.filter((t) => t !== primaryStageTile);
    return (
      <div className="w-full h-full min-h-0 flex flex-col lg:flex-row gap-2.5 sm:gap-3">
        <div className="flex-1 min-h-0">
          <VideoTile
            tile={primaryStageTile}
            isPinned={primaryStageTile.participant.socketId === pinnedSocketId}
            mirrorLocal={mirrorLocal}
            onTogglePin={onTogglePin}
          />
        </div>
        <div className="lg:w-64 flex lg:flex-col gap-2 sm:gap-2.5 overflow-x-auto lg:overflow-y-auto shrink-0 pb-0.5">
          {stripTiles.map((tile) => (
            <div key={`${tile.participant.socketId}-${tile.isScreenShare ? 'scr' : 'cam'}`} className="w-36 sm:w-48 lg:w-full shrink-0">
              <VideoTile
                tile={tile}
                compact
                isPinned={tile.participant.socketId === pinnedSocketId}
                mirrorLocal={mirrorLocal}
                onTogglePin={onTogglePin}
              />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const count = tiles.length;
  const gridCols =
    count <= 1
      ? 'grid-cols-1 max-w-4xl mx-auto'
      : count === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : count <= 4
          ? 'grid-cols-1 sm:grid-cols-2'
          : count <= 6
            ? 'grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4';

  return (
    <div className={`w-full h-full min-h-0 grid ${gridCols} gap-2.5 sm:gap-3 auto-rows-fr`}>
      {tiles.map((tile) => (
        <VideoTile
          key={`${tile.participant.socketId}-${tile.isScreenShare ? 'scr' : 'cam'}`}
          tile={tile}
          isPinned={tile.participant.socketId === pinnedSocketId}
          mirrorLocal={mirrorLocal}
          onTogglePin={onTogglePin}
        />
      ))}
    </div>
  );
};
