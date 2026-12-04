import React from 'react';
import {
  Check,
  Download,
  HardDriveDownload,
  ListPlus,
  Pause,
  Play,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatDateReadable,
  formatDuration,
  formatFileSize,
  getDownloadUrl,
  type Sermon,
} from '../types';

interface SermonDetailModalProps {
  sermon: Sermon | null;
  isActive: boolean;
  isPlaying: boolean;
  isSavedOffline: boolean;
  isInPlaylist: boolean;
  isAuthenticated: boolean;
  savingProgress?: number;
  isAdmin: boolean;
  onClose: () => void;
  onPlayToggle: (sermon: Sermon) => void;
  onDownloadDevice: (sermon: Sermon) => void;
  onRequireAuthForDownload: (sermon: Sermon) => void;
  onSaveOffline: (sermon: Sermon) => void;
  onRemoveOffline: (sermon: Sermon) => void;
  onAddToPlaylist: (sermon: Sermon) => void;
  onDeleteSermon: (sermon: Sermon) => void;
  onShare: (sermon: Sermon) => void;
}

export const SermonDetailModal: React.FC<SermonDetailModalProps> = ({
  sermon,
  isActive,
  isPlaying,
  isSavedOffline,
  isInPlaylist,
  isAuthenticated,
  savingProgress,
  isAdmin,
  onClose,
  onPlayToggle,
  onDownloadDevice,
  onRequireAuthForDownload,
  onSaveOffline,
  onRemoveOffline,
  onAddToPlaylist,
  onDeleteSermon,
  onShare,
}) => {
  if (!sermon) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sermon-detail-title"
    >
      <div className="w-full sm:max-w-2xl max-h-[90vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FBF9F5] border border-[#E6E0D6] shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between px-6 py-4 bg-[#FBF9F5]/95 backdrop-blur-md border-b border-[#E6E0D6]">
          <span className="text-xs uppercase tracking-widest text-[#78716C] font-medium">
            {sermon.series}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onAddToPlaylist(sermon)}
              aria-label="Add sermon to playlist"
              className={`min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                isInPlaylist
                  ? 'text-[#1B4D3E] bg-[#1B4D3E]/10 hover:bg-[#1B4D3E]/15'
                  : 'text-[#1C1917] hover:bg-[#EFEAE0]'
              }`}
            >
              <ListPlus className="w-4 h-4" />
              <span>{isInPlaylist ? 'In Playlist' : 'Playlist'}</span>
            </button>
            <button
              type="button"
              onClick={() => onShare(sermon)}
              aria-label="Share sermon link"
              className="min-h-[44px] px-3 inline-flex items-center gap-1.5 rounded-lg text-xs font-medium text-[#1C1917] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
            >
              <Share2 className="w-4 h-4" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sermon details"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div className="flex flex-col sm:flex-row gap-5">
            <div className="w-full sm:w-44 aspect-4/3 sm:aspect-square rounded-xl overflow-hidden bg-[#EFEAE0] border border-[#E6E0D6] shrink-0">
              <img
                src={sermon.coverUrl}
                alt={sermon.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="min-w-0 flex-1">
              <p className="text-xs text-[#78716C]">
                {sermon.scripture} · {formatDateReadable(sermon.datePreached)} ·{' '}
                {sermon.mediaType === 'video' ? 'Video' : 'Audio'}
              </p>
              <h2
                id="sermon-detail-title"
                className="text-3xl font-serif font-semibold text-[#1C1917] leading-tight mt-1.5"
              >
                {sermon.title}
              </h2>
              <p className="text-sm font-medium text-[#44403C] mt-2">{sermon.speaker}</p>

              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-xs font-mono tabular-nums text-[#78716C]">
                <span>Duration {formatDuration(sermon.durationSeconds)}</span>
                <span>Size {formatFileSize(sermon.fileSizeBytes)}</span>
                <span>{sermon.streams} streams</span>
                <span>{sermon.downloads} downloads</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => onPlayToggle(sermon)}
              className="min-h-[44px] px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#143D31] transition-colors cursor-pointer"
            >
              {isActive && isPlaying ? (
                <>
                  <Pause className="w-4 h-4" />
                  <span>Pause Stream</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4" />
                  <span>Stream Online</span>
                </>
              )}
            </button>

            {isAuthenticated ? (
              <a
                href={getDownloadUrl(sermon)}
                download
                onClick={() => onDownloadDevice(sermon)}
                className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#1B4D3E] text-[#1B4D3E] bg-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#1B4D3E]/5 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download to Device</span>
              </a>
            ) : (
              <button
                type="button"
                onClick={() => onRequireAuthForDownload(sermon)}
                className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#1B4D3E] text-[#1B4D3E] bg-white text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#1B4D3E]/5 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download to Device</span>
              </button>
            )}

            {isSavedOffline ? (
              <button
                type="button"
                onClick={() => onRemoveOffline(sermon)}
                className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#D8D0C3] bg-[#F3EFE8] text-[#1C1917] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#E8E2D6] transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4 text-[#14532D]" />
                <span>Saved Offline</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={savingProgress !== undefined}
                onClick={() => onSaveOffline(sermon)}
                className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#D8D0C3] bg-white text-[#1C1917] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#F3EFE8] transition-colors cursor-pointer disabled:opacity-60"
              >
                <HardDriveDownload className="w-4 h-4" />
                <span>
                  {savingProgress !== undefined ? `Saving ${savingProgress}%` : 'Save for Offline'}
                </span>
              </button>
            )}
          </div>

          <div className="border-t border-[#E6E0D6] pt-5">
            <div>
              <h3 className="text-lg font-serif font-semibold text-[#1C1917]">Message Summary</h3>
              <p className="text-sm text-[#44403C] leading-relaxed mt-1.5">{sermon.summary}</p>
            </div>
          </div>

          {isAdmin && (
            <div className="border-t border-[#E6E0D6] pt-4 flex justify-end">
              <button
                type="button"
                onClick={() => onDeleteSermon(sermon)}
                className="min-h-[44px] px-4 py-2 rounded-lg text-sm font-medium text-[#9A3412] hover:bg-[#9A3412]/10 inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Remove Sermon from Archive</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
