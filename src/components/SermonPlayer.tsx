import React, {useEffect, useRef, useState} from 'react';
import {
  Check,
  ChevronUp,
  Download,
  ListPlus,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {formatDuration, getDownloadUrl, type Sermon} from '../types';

interface SermonPlayerProps {
  sermon: Sermon | null;
  mediaSourceUrl: string | null;
  isOfflineSource: boolean;
  isPlaying: boolean;
  isInPlaylist: boolean;
  isAuthenticated: boolean;
  guestPreviewLimitSeconds: number;
  guestRemainingSeconds: number;
  isPreviewLocked: boolean;
  activePlaylistName?: string | null;
  queuePosition?: {index: number; total: number} | null;
  onPlayStateChange: (playing: boolean) => void;
  onDownload: (sermon: Sermon) => void;
  onRequireAuthForPreview: () => void;
  onRequireAuthForDownload: (sermon: Sermon) => void;
  onOpenAddToPlaylist: (sermon: Sermon) => void;
  onPrevTrack?: () => void;
  onNextTrack?: () => void;
  onTrackEnded?: () => void;
  onClose: () => void;
}

const SPEED_OPTIONS = [1, 1.25, 1.5, 2];

export const SermonPlayer: React.FC<SermonPlayerProps> = ({
  sermon,
  mediaSourceUrl,
  isOfflineSource,
  isPlaying,
  isInPlaylist,
  isAuthenticated,
  guestPreviewLimitSeconds,
  guestRemainingSeconds,
  isPreviewLocked,
  activePlaylistName,
  queuePosition,
  onPlayStateChange,
  onDownload,
  onRequireAuthForPreview,
  onRequireAuthForDownload,
  onOpenAddToPlaylist,
  onPrevTrack,
  onNextTrack,
  onTrackEnded,
  onClose,
}) => {
  const mediaRef = useRef<HTMLAudioElement | HTMLVideoElement | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  useEffect(() => {
    setCurrentTime(0);
    setDuration(sermon?.durationSeconds || 0);
    setMediaError(null);
    if (sermon?.mediaType === 'video') {
      setIsExpanded(true);
    }
  }, [sermon?.id, sermon?.durationSeconds, sermon?.mediaType]);

  useEffect(() => {
    const el = mediaRef.current;
    if (!el || !mediaSourceUrl) return;
    el.playbackRate = playbackRate;
    el.muted = isMuted;

    if (isPlaying) {
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          onPlayStateChange(false);
        });
      }
    } else {
      el.pause();
    }
  }, [isPlaying, mediaSourceUrl, playbackRate, isMuted, onPlayStateChange]);

  useEffect(() => {
    if (!sermon || !('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: sermon.title,
      artist: sermon.speaker,
      album: `${sermon.series} · Saving Grace Pentecostal Church`,
      artwork: [
        {
          src: sermon.coverUrl,
          sizes: '512x512',
          type: 'image/jpeg',
        },
      ],
    });

    navigator.mediaSession.setActionHandler('play', () => onPlayStateChange(true));
    navigator.mediaSession.setActionHandler('pause', () => onPlayStateChange(false));
    navigator.mediaSession.setActionHandler('seekbackward', () => {
      if (mediaRef.current) {
        mediaRef.current.currentTime = Math.max(0, mediaRef.current.currentTime - 15);
      }
    });
    navigator.mediaSession.setActionHandler('seekforward', () => {
      if (mediaRef.current) {
        mediaRef.current.currentTime = Math.min(
          mediaRef.current.duration || 0,
          mediaRef.current.currentTime + 30,
        );
      }
    });
  }, [sermon, onPlayStateChange]);

  if (!sermon || !mediaSourceUrl) {
    return null;
  }

  const effectiveDuration = duration > 0 ? duration : sermon.durationSeconds || 1;
  const progressPct = Math.min(100, Math.max(0, (currentTime / effectiveDuration) * 100));

  const enforceGuestLimitAtTime = (targetTime: number): boolean => {
    if (!isAuthenticated && (isPreviewLocked || targetTime >= guestPreviewLimitSeconds)) {
      if (mediaRef.current) {
        mediaRef.current.pause();
        const clamped = Math.min(targetTime, guestPreviewLimitSeconds);
        mediaRef.current.currentTime = clamped;
        setCurrentTime(clamped);
      }
      onPlayStateChange(false);
      onRequireAuthForPreview();
      return true;
    }
    return false;
  };

  const handleMediaTimeUpdate = (nextTime: number) => {
    if (enforceGuestLimitAtTime(nextTime)) return;
    setCurrentTime(nextTime);
  };

  const handlePlayButtonClick = () => {
    if (!isPlaying && !isAuthenticated && (isPreviewLocked || currentTime >= guestPreviewLimitSeconds)) {
      onRequireAuthForPreview();
      return;
    }
    onPlayStateChange(!isPlaying);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = Number(e.target.value);
    if (!isAuthenticated && (isPreviewLocked || next >= guestPreviewLimitSeconds)) {
      const clamped = Math.min(next, guestPreviewLimitSeconds);
      setCurrentTime(clamped);
      if (mediaRef.current) {
        mediaRef.current.currentTime = clamped;
        mediaRef.current.pause();
      }
      onPlayStateChange(false);
      onRequireAuthForPreview();
      return;
    }
    setCurrentTime(next);
    if (mediaRef.current) {
      mediaRef.current.currentTime = next;
    }
  };

  const skipBy = (delta: number) => {
    if (!mediaRef.current) return;
    const target = Math.max(0, Math.min(effectiveDuration, mediaRef.current.currentTime + delta));
    if (!isAuthenticated && delta > 0 && (isPreviewLocked || target >= guestPreviewLimitSeconds)) {
      const clamped = Math.min(target, guestPreviewLimitSeconds);
      mediaRef.current.currentTime = clamped;
      mediaRef.current.pause();
      setCurrentTime(clamped);
      onPlayStateChange(false);
      onRequireAuthForPreview();
      return;
    }
    mediaRef.current.currentTime = target;
    setCurrentTime(target);
  };

  const cycleSpeed = () => {
    const idx = SPEED_OPTIONS.indexOf(playbackRate);
    const next = SPEED_OPTIONS[(idx + 1) % SPEED_OPTIONS.length];
    setPlaybackRate(next);
  };

  const isVideo = sermon.mediaType === 'video';

  return (
    <>
      {isExpanded && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end md:items-center justify-center p-0 md:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Sermon Player"
        >
          <div className="w-full md:max-w-2xl rounded-t-3xl md:rounded-2xl bg-[#FBF9F5] border border-[#E6E0D6] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E6E0D6]">
              <div className="min-w-0">
                <p className="text-xs uppercase tracking-widest text-[#78716C] truncate">
                  {isOfflineSource ? 'Playing from Offline Library' : 'Streaming Online'}
                  {activePlaylistName && queuePosition
                    ? ` · ${activePlaylistName} (${queuePosition.index + 1}/${queuePosition.total})`
                    : ''}
                  {!isAuthenticated
                    ? isPreviewLocked
                      ? ' · Sign in to continue'
                      : ` · Preview ${formatDuration(guestRemainingSeconds)} left`
                    : ''}
                </p>
                <p className="text-sm font-medium text-[#1C1917] truncate mt-0.5">
                  {sermon.series} · {sermon.scripture}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsExpanded(false)}
                aria-label="Minimize player"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 sm:p-6">
              {isVideo ? (
                <div className="aspect-video w-full rounded-xl overflow-hidden bg-[#1C1917]">
                  <video
                    ref={(node) => {
                      mediaRef.current = node;
                    }}
                    src={mediaSourceUrl}
                    controls
                    playsInline
                    className="w-full h-full object-contain"
                    onTimeUpdate={(e) => handleMediaTimeUpdate(e.currentTarget.currentTime)}
                    onSeeking={(e) => enforceGuestLimitAtTime(e.currentTarget.currentTime)}
                    onLoadedMetadata={(e) => {
                      if (Number.isFinite(e.currentTarget.duration)) {
                        setDuration(e.currentTarget.duration);
                      }
                    }}
                    onPlay={() => {
                      if (!isAuthenticated && isPreviewLocked) {
                        mediaRef.current?.pause();
                        onPlayStateChange(false);
                        onRequireAuthForPreview();
                        return;
                      }
                      onPlayStateChange(true);
                    }}
                    onPause={() => onPlayStateChange(false)}
                    onEnded={() => {
                      if (onTrackEnded) {
                        onTrackEnded();
                      } else {
                        onPlayStateChange(false);
                      }
                    }}
                    onError={() => setMediaError('Could not load video stream.')}
                  />
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-5 items-center">
                  <div className="w-40 h-40 sm:w-44 sm:h-44 rounded-xl overflow-hidden bg-[#EFEAE0] shrink-0 border border-[#E6E0D6]">
                    <img
                      src={sermon.coverUrl}
                      alt={sermon.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="text-center sm:text-left min-w-0 flex-1">
                    <h3 className="text-2xl sm:text-3xl font-serif font-semibold text-[#1C1917] leading-tight">
                      {sermon.title}
                    </h3>
                    <p className="text-sm text-[#57534E] mt-2">{sermon.speaker}</p>
                    <p className="text-xs font-mono tabular-nums text-[#78716C] mt-1">
                      {sermon.scripture} · {sermon.datePreached}
                    </p>
                  </div>
                </div>
              )}

              {mediaError && (
                <p className="mt-4 text-sm text-[#9A3412] bg-[#9A3412]/10 px-3 py-2 rounded-lg">
                  {mediaError}
                </p>
              )}

              <div className="mt-6">
                <input
                  type="range"
                  min={0}
                  max={effectiveDuration}
                  step={0.5}
                  value={currentTime}
                  onChange={handleSeek}
                  aria-label="Seek sermon timeline"
                  className="w-full accent-[#1B4D3E] cursor-pointer h-2"
                />
                <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#57534E] mt-1.5">
                  <span>{formatDuration(currentTime)}</span>
                  <span>{formatDuration(effectiveDuration)}</span>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={cycleSpeed}
                  className="min-h-[44px] px-3 rounded-lg border border-[#D8D0C3] text-xs font-mono font-medium text-[#1C1917] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
                >
                  {playbackRate}x
                </button>

                <div className="flex items-center gap-1.5 sm:gap-3">
                  {onPrevTrack && (
                    <button
                      type="button"
                      onClick={onPrevTrack}
                      aria-label="Previous sermon in playlist"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#1C1917] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
                    >
                      <SkipBack className="w-5 h-5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => skipBy(-15)}
                    aria-label="Rewind 15 seconds"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#1C1917] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={handlePlayButtonClick}
                    aria-label={isPlaying ? 'Pause sermon' : 'Play sermon'}
                    className="min-h-[52px] min-w-[52px] flex items-center justify-center rounded-full bg-[#1B4D3E] text-[#FBF9F5] hover:bg-[#143D31] transition-colors cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-6 h-6" /> : <Play className="w-6 h-6 ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => skipBy(30)}
                    aria-label="Forward 30 seconds"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#1C1917] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
                  >
                    <RotateCw className="w-5 h-5" />
                  </button>
                  {onNextTrack && (
                    <button
                      type="button"
                      onClick={onNextTrack}
                      aria-label="Next sermon in playlist"
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#1C1917] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
                    >
                      <SkipForward className="w-5 h-5" />
                    </button>
                  )}
                </div>

                {isAuthenticated ? (
                  <a
                    href={getDownloadUrl(sermon)}
                    download
                    onClick={() => onDownload(sermon)}
                    aria-label="Download sermon file"
                    className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#D8D0C3] text-xs font-medium text-[#1C1917] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap"
                  >
                    <Download className="w-4 h-4" />
                    <span className="hidden sm:inline">Save File</span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => onRequireAuthForDownload(sermon)}
                    aria-label="Sign in to download sermon file"
                    className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#D8D0C3] text-xs font-medium text-[#1C1917] hover:bg-[#EFEAE0] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span className="hidden sm:inline">Save File</span>
                  </button>
                )}
              </div>

              <div className="mt-4 pt-4 border-t border-[#E6E0D6] flex items-center justify-between gap-3">
                <p className="text-xs text-[#57534E] truncate">
                  {isInPlaylist
                    ? 'Saved in your personal playlist'
                    : 'Save this message to a personal playlist'}
                </p>
                <button
                  type="button"
                  onClick={() => onOpenAddToPlaylist(sermon)}
                  className={`min-h-[44px] px-4 py-2 rounded-lg border text-xs font-medium inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isInPlaylist
                      ? 'border-[#1B4D3E] bg-[#1B4D3E]/10 text-[#1B4D3E] hover:bg-[#1B4D3E]/15'
                      : 'border-[#D8D0C3] bg-white text-[#1C1917] hover:bg-[#F3EFE8]'
                  }`}
                >
                  {isInPlaylist ? (
                    <Check className="w-4 h-4 text-[#1B4D3E]" />
                  ) : (
                    <ListPlus className="w-4 h-4" />
                  )}
                  <span>{isInPlaylist ? 'Manage Playlists' : 'Add to Playlist'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hidden/background audio element when playing audio or minimized */}
      {!isVideo && (
        <audio
          ref={(node) => {
            mediaRef.current = node;
          }}
          src={mediaSourceUrl}
          preload="metadata"
          onTimeUpdate={(e) => handleMediaTimeUpdate(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            if (Number.isFinite(e.currentTarget.duration)) {
              setDuration(e.currentTarget.duration);
            }
          }}
          onPlay={() => {
            if (!isAuthenticated && isPreviewLocked) {
              mediaRef.current?.pause();
              onPlayStateChange(false);
              onRequireAuthForPreview();
              return;
            }
            onPlayStateChange(true);
          }}
          onPause={() => onPlayStateChange(false)}
          onEnded={() => {
            if (onTrackEnded) {
              onTrackEnded();
            } else {
              onPlayStateChange(false);
            }
          }}
          onError={() => setMediaError('Could not load audio stream.')}
        />
      )}

      {/* Sleek single-row docked streaming bar (keeps mobile sticky height minimal) */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E0D6] shadow-lg">
        <div className="h-0.5 w-full bg-[#EFEAE0]">
          <div
            className="h-full bg-[#1B4D3E] transition-[width] duration-150"
            style={{width: `${progressPct}%`}}
          />
        </div>
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-[56px] sm:h-[64px] flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setIsExpanded(true)}
            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
          >
            <img
              src={sermon.coverUrl}
              alt={sermon.title}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-lg object-cover border border-[#E6E0D6] shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#1C1917] truncate">{sermon.title}</p>
              <p className="text-xs text-[#57534E] truncate">
                {sermon.speaker} ·{' '}
                <span className="font-mono tabular-nums">
                  {formatDuration(currentTime)} / {formatDuration(effectiveDuration)}
                </span>
                {!isAuthenticated && (
                  <span className="hidden sm:inline text-[#1B4D3E] font-medium">
                    {isPreviewLocked
                      ? ' · Sign in to continue'
                      : ` · Preview ${formatDuration(guestRemainingSeconds)} left`}
                  </span>
                )}
              </p>
            </div>
          </button>

          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Unmute' : 'Mute'}
              className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
            >
              {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={handlePlayButtonClick}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full bg-[#1B4D3E] text-[#FBF9F5] hover:bg-[#143D31] transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
            </button>

            <button
              type="button"
              onClick={() => onOpenAddToPlaylist(sermon)}
              title={isInPlaylist ? 'In playlist — tap to manage' : 'Add to playlist'}
              aria-label={`Add ${sermon.title} to a playlist`}
              className={`min-h-[44px] min-w-[44px] sm:px-3 flex items-center justify-center gap-1.5 rounded-lg transition-colors cursor-pointer ${
                isInPlaylist
                  ? 'bg-[#1B4D3E]/10 text-[#1B4D3E] hover:bg-[#1B4D3E]/15'
                  : 'text-[#1C1917] hover:bg-[#F3EFE8]'
              }`}
            >
              <ListPlus className="w-4 h-4 shrink-0" />
              <span className="hidden md:inline text-xs font-medium whitespace-nowrap">
                {isInPlaylist ? 'Playlists' : 'Add to Playlist'}
              </span>
            </button>

            {isAuthenticated ? (
              <a
                href={getDownloadUrl(sermon)}
                download
                onClick={() => onDownload(sermon)}
                aria-label="Download sermon to mobile device"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#1C1917] hover:bg-[#F3EFE8] transition-colors"
              >
                <Download className="w-4 h-4" />
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onRequireAuthForDownload(sermon)}
                aria-label="Sign in to download sermon to mobile device"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#1C1917] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsExpanded(true)}
              aria-label="Expand player"
              className="hidden sm:flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close player"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
