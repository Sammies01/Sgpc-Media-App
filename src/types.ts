export interface Sermon {
  id: string;
  title: string;
  speaker: string;
  series: string;
  scripture: string;
  datePreached: string;
  durationSeconds: number;
  mediaType: 'audio' | 'video';
  mediaFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  coverUrl: string;
  summary: string;
  notes: string[];
  streams: number;
  downloads: number;
  featured?: boolean;
  published?: boolean;
  createdAt: string;
}

export interface AdminStatus {
  configured: boolean;
  needsClaim: boolean;
  authenticated: boolean;
  envConfigured?: boolean;
  hasCustomPasscode?: boolean;
}

export interface Playlist {
  id: string;
  name: string;
  sermonIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ChurchServiceScheduleItem {
  id: string;
  name: string;
  day: string;
  time: string;
  description?: string;
  isMidweek?: boolean;
}

export interface ChurchServicesConfig {
  headline: string;
  notice?: string;
  services: ChurchServiceScheduleItem[];
  updatedAt: string;
}

export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '0:00';
  }
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 MB';
  }
  if (bytes < 1024 * 1024) {
    return `${Math.round(bytes / 1024)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDateReadable(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return isoDate;
  }
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function getStreamUrl(sermon: Sermon): string {
  return `/api/media/${encodeURIComponent(sermon.mediaFilename)}`;
}

export function getDownloadUrl(sermon: Sermon): string {
  return `/api/media/${encodeURIComponent(sermon.mediaFilename)}?download=1&title=${encodeURIComponent(sermon.title)}`;
}
