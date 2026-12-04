import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Calendar,
  Check,
  ChevronDown,
  Download,
  HardDriveDownload,
  Headphones,
  ListMusic,
  ListPlus,
  LogIn,
  LogOut,
  Menu,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Share2,
  Trash2,
  Video,
  WifiOff,
  X,
} from 'lucide-react';
import {AddToPlaylistModal} from './components/AddToPlaylistModal';
import {AdminPortalPage} from './components/AdminPortalPage';
import {DaysOfServiceModal} from './components/DaysOfServiceModal';
import {type AuthModalReason, MemberAuthModal} from './components/MemberAuthModal';
import {NavigationDrawer} from './components/NavigationDrawer';
import {PWAInstallButton} from './components/PWAInstallButton';
import {SermonDetailModal} from './components/SermonDetailModal';
import {SermonPlayer} from './components/SermonPlayer';
import {auth} from './lib/firebase';
import {useMemberAuth} from './hooks/useMemberAuth';
import {useOfflineLibrary} from './hooks/useOfflineLibrary';
import {useOnlineStatus} from './hooks/useOnlineStatus';
import {usePlaylists} from './hooks/usePlaylists';
import {
  formatDateReadable,
  formatDuration,
  formatFileSize,
  getDownloadUrl,
  type ChurchServicesConfig,
  type Playlist,
  type Sermon,
} from './types';

type MediaFilter = 'all' | 'offline' | 'audio' | 'video';
type SortOrder = 'newest' | 'oldest' | 'popular';

type PendingAuthAction =
  | {type: 'resume_playback'; sermon?: Sermon; playlistId?: string | null}
  | {type: 'download'; sermon: Sermon}
  | {type: 'save_offline'; sermons: Sermon[]}
  | null;

const GUEST_PREVIEW_LIMIT_SECONDS = 180;

export default function App() {
  const isOnline = useOnlineStatus();
  const {user, authReady, signOutMember} = useMemberAuth();
  const {
    savedEntries,
    savingIds,
    offlineError,
    clearOfflineError,
    isSavedOffline,
    saveForOffline,
    removeFromOffline,
    resolvePlayableUrl,
    totalOfflineBytes,
  } = useOfflineLibrary();
  const {
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    removeSermonFromPlaylist,
    toggleSermonInPlaylist,
    isSermonInAnyPlaylist,
  } = usePlaylists();

  const [sermons, setSermons] = useState<Sermon[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all');
  const [selectedSeries, setSelectedSeries] = useState<string>('all');
  const [sortOrder, setSortOrder] = useState<SortOrder>('newest');

  const [activeSermon, setActiveSermon] = useState<Sermon | null>(null);
  const [activeMediaUrl, setActiveMediaUrl] = useState<string | null>(null);
  const [isOfflinePlayback, setIsOfflinePlayback] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [guestUsedSeconds, setGuestUsedSeconds] = useState(0);
  const [authModalReason, setAuthModalReason] = useState<AuthModalReason>(null);
  const [pendingAuthAction, setPendingAuthAction] = useState<PendingAuthAction>(null);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [navigationDrawerOpen, setNavigationDrawerOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);
  const recordedStreamsRef = useRef<Set<string>>(new Set());

  const [isAdminRoute, setIsAdminRoute] = useState(
    () => typeof window !== 'undefined' && window.location.pathname.startsWith('/admin'),
  );
  const [detailSermon, setDetailSermon] = useState<Sermon | null>(null);
  const [playlistPickerSermon, setPlaylistPickerSermon] = useState<Sermon | null>(null);
  const [showCreatePlaylistForm, setShowCreatePlaylistForm] = useState(false);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [renamingPlaylistId, setRenamingPlaylistId] = useState<string | null>(null);
  const [renamePlaylistDraft, setRenamePlaylistDraft] = useState('');
  const [confirmDeletePlaylistId, setConfirmDeletePlaylistId] = useState<string | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [servicesConfig, setServicesConfig] = useState<ChurchServicesConfig | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const cached = localStorage.getItem('sgpc_services_schedule');
        if (cached) return JSON.parse(cached);
      } catch {
        // ignore
      }
    }
    return null;
  });
  const [showServicesScheduleModal, setShowServicesScheduleModal] = useState(false);

  const isAuthenticated = Boolean(user);
  const isPreviewLocked = !isAuthenticated && guestUsedSeconds >= GUEST_PREVIEW_LIMIT_SECONDS;
  const guestRemainingSeconds = Math.max(0, GUEST_PREVIEW_LIMIT_SECONDS - guestUsedSeconds);

  useEffect(() => {
    const handlePopState = () => {
      setIsAdminRoute(window.location.pathname.startsWith('/admin'));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateTo = useCallback((path: '/' | '/admin') => {
    if (window.location.pathname !== path) {
      window.history.pushState({}, '', path);
    }
    setIsAdminRoute(path === '/admin');
    window.scrollTo({top: 0, behavior: 'smooth'});
  }, []);

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3500);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  useEffect(() => {
    if (isAuthenticated) {
      setGuestUsedSeconds(0);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isPlaying || !activeSermon || isAuthenticated || isAdminRoute) return;
    const timer = window.setInterval(() => {
      setGuestUsedSeconds((prev) => {
        const next = prev + 1;
        if (next >= GUEST_PREVIEW_LIMIT_SECONDS) {
          return GUEST_PREVIEW_LIMIT_SECONDS;
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeSermon, isAuthenticated, isAdminRoute]);

  useEffect(() => {
    if (isPreviewLocked && isPlaying) {
      setIsPlaying(false);
      setPendingAuthAction({
        type: 'resume_playback',
        sermon: activeSermon || undefined,
        playlistId: activePlaylistId,
      });
      setAuthModalReason('preview_limit');
    }
  }, [isPreviewLocked, isPlaying, activeSermon, activePlaylistId]);

  useEffect(() => {
    if (!profileMenuOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [profileMenuOpen]);

  const fetchSermons = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const res = await fetch('/api/sermons');
      if (!res.ok) {
        throw new Error('Could not load church sermons.');
      }
      const data = await res.json();
      setSermons(Array.isArray(data.sermons) ? data.sermons : []);
    } catch {
      if (savedEntries.length > 0) {
        setSermons(savedEntries.map((entry) => entry.sermon));
      } else {
        setLoadError('Unable to reach the sermon archive right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [savedEntries]);

  const fetchServicesSchedule = useCallback(async () => {
    try {
      const res = await fetch('/api/services');
      if (res.ok) {
        const data: ChurchServicesConfig = await res.json();
        setServicesConfig(data);
        try {
          localStorage.setItem('sgpc_services_schedule', JSON.stringify(data));
        } catch {
          // ignore
        }
      }
    } catch {
      // offline fallback
    }
  }, []);

  useEffect(() => {
    fetchSermons();
    fetchServicesSchedule();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
    };
  }, []);

  const displayedSourceSermons = useMemo(() => {
    if (sermons.length > 0) return sermons;
    return savedEntries.map((entry) => entry.sermon);
  }, [sermons, savedEntries]);

  const seriesList = useMemo(() => {
    const unique = new Set<string>();
    for (const s of displayedSourceSermons) {
      if (s.series) unique.add(s.series);
    }
    return Array.from(unique);
  }, [displayedSourceSermons]);

  const featuredSermon =
    displayedSourceSermons.find((s) => s.featured) || displayedSourceSermons[0] || null;

  useEffect(() => {
    if (displayedSourceSermons.length === 0) return;
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get('sermon');
    if (sharedId) {
      const match = displayedSourceSermons.find((s) => s.id === sharedId);
      if (match) {
        setDetailSermon(match);
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
  }, [displayedSourceSermons]);

  const filteredSermons = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = displayedSourceSermons.filter((sermon) => {
      if (mediaFilter === 'offline' && !isSavedOffline(sermon.id)) return false;
      if (mediaFilter === 'audio' && sermon.mediaType !== 'audio') return false;
      if (mediaFilter === 'video' && sermon.mediaType !== 'video') return false;
      if (selectedSeries !== 'all' && sermon.series !== selectedSeries) return false;
      if (!query) return true;
      return (
        sermon.title.toLowerCase().includes(query) ||
        sermon.speaker.toLowerCase().includes(query) ||
        sermon.series.toLowerCase().includes(query) ||
        sermon.scripture.toLowerCase().includes(query)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortOrder === 'oldest') {
        return a.datePreached.localeCompare(b.datePreached) || a.createdAt.localeCompare(b.createdAt);
      }
      if (sortOrder === 'popular') {
        return b.streams - a.streams || b.datePreached.localeCompare(a.datePreached);
      }
      return b.datePreached.localeCompare(a.datePreached) || b.createdAt.localeCompare(a.createdAt);
    });
  }, [displayedSourceSermons, mediaFilter, selectedSeries, searchQuery, sortOrder, isSavedOffline]);

  const recordMetric = useCallback(async (sermonId: string, type: 'stream' | 'download') => {
    try {
      const res = await fetch(`/api/sermons/${encodeURIComponent(sermonId)}/metrics`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type}),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.sermon) {
          setSermons((prev) => prev.map((s) => (s.id === sermonId ? data.sermon : s)));
          setDetailSermon((prev) => (prev && prev.id === sermonId ? data.sermon : prev));
        }
      }
    } catch {
      // Ignore metric update failure while offline
    }
  }, []);

  const startSermonPlayback = useCallback(
    async (sermon: Sermon, playlistId: string | null = null, bypassPreviewGate = false) => {
      if (!bypassPreviewGate && isPreviewLocked) {
        setIsPlaying(false);
        setPendingAuthAction({type: 'resume_playback', sermon, playlistId});
        setAuthModalReason('preview_limit');
        return;
      }

      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }

      const resolved = await resolvePlayableUrl(sermon);
      if (resolved.fromCache) {
        blobUrlRef.current = resolved.url;
      }

      setActivePlaylistId(playlistId);
      setActiveSermon(sermon);
      setActiveMediaUrl(resolved.url);
      setIsOfflinePlayback(resolved.fromCache);
      setIsPlaying(true);

      if (!recordedStreamsRef.current.has(sermon.id)) {
        recordedStreamsRef.current.add(sermon.id);
        recordMetric(sermon.id, 'stream');
      }
    },
    [isPreviewLocked, resolvePlayableUrl, recordMetric],
  );

  const handlePlayToggle = useCallback(
    async (sermon: Sermon) => {
      if (activeSermon?.id === sermon.id) {
        if (!isPlaying && isPreviewLocked) {
          setPendingAuthAction({
            type: 'resume_playback',
            sermon,
            playlistId: activePlaylistId,
          });
          setAuthModalReason('preview_limit');
          return;
        }
        setIsPlaying((prev) => !prev);
        return;
      }
      await startSermonPlayback(sermon, null);
    },
    [activeSermon?.id, activePlaylistId, isPlaying, isPreviewLocked, startSermonPlayback],
  );

  const sermonMap = useMemo(() => {
    const map = new Map<string, Sermon>();
    for (const s of displayedSourceSermons) {
      map.set(s.id, s);
    }
    return map;
  }, [displayedSourceSermons]);

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || null,
    [playlists, activePlaylistId],
  );

  const activePlaylistSermons = useMemo(() => {
    if (!activePlaylist) return [];
    return activePlaylist.sermonIds
      .map((id) => sermonMap.get(id))
      .filter((s): s is Sermon => Boolean(s));
  }, [activePlaylist, sermonMap]);

  const activeQueueIndex = useMemo(() => {
    if (!activeSermon || activePlaylistSermons.length === 0) return -1;
    return activePlaylistSermons.findIndex((s) => s.id === activeSermon.id);
  }, [activeSermon, activePlaylistSermons]);

  const handlePlayPlaylist = useCallback(
    async (playlist: Playlist, targetSermon?: Sermon) => {
      const tracks = playlist.sermonIds
        .map((id) => sermonMap.get(id))
        .filter((s): s is Sermon => Boolean(s));
      if (tracks.length === 0) {
        showToast(`"${playlist.name}" has no playable sermons yet.`);
        return;
      }
      const nextTrack = targetSermon || tracks[0];
      if (activeSermon?.id === nextTrack.id && activePlaylistId === playlist.id) {
        if (!isPlaying && isPreviewLocked) {
          setPendingAuthAction({
            type: 'resume_playback',
            sermon: nextTrack,
            playlistId: playlist.id,
          });
          setAuthModalReason('preview_limit');
          return;
        }
        setIsPlaying((prev) => !prev);
        return;
      }
      await startSermonPlayback(nextTrack, playlist.id);
    },
    [
      sermonMap,
      activeSermon?.id,
      activePlaylistId,
      isPlaying,
      isPreviewLocked,
      startSermonPlayback,
      showToast,
    ],
  );

  const handlePrevPlaylistTrack = useCallback(() => {
    if (!activePlaylist || activePlaylistSermons.length === 0 || activeQueueIndex <= 0) return;
    startSermonPlayback(activePlaylistSermons[activeQueueIndex - 1], activePlaylist.id);
  }, [activePlaylist, activePlaylistSermons, activeQueueIndex, startSermonPlayback]);

  const handleNextPlaylistTrack = useCallback(() => {
    if (
      !activePlaylist ||
      activePlaylistSermons.length === 0 ||
      activeQueueIndex === -1 ||
      activeQueueIndex + 1 >= activePlaylistSermons.length
    ) {
      return;
    }
    startSermonPlayback(activePlaylistSermons[activeQueueIndex + 1], activePlaylist.id);
  }, [activePlaylist, activePlaylistSermons, activeQueueIndex, startSermonPlayback]);

  const handleTrackEnded = useCallback(() => {
    if (
      activePlaylist &&
      activeQueueIndex !== -1 &&
      activeQueueIndex + 1 < activePlaylistSermons.length
    ) {
      startSermonPlayback(activePlaylistSermons[activeQueueIndex + 1], activePlaylist.id);
    } else {
      setIsPlaying(false);
    }
  }, [activePlaylist, activeQueueIndex, activePlaylistSermons, startSermonPlayback]);

  const handleDeviceDownload = useCallback(
    (sermon: Sermon) => {
      recordMetric(sermon.id, 'download');
      showToast(`Downloading "${sermon.title}" to your device`);
    },
    [recordMetric, showToast],
  );

  const triggerProgrammaticDownload = useCallback(
    (sermon: Sermon) => {
      const link = document.createElement('a');
      link.href = getDownloadUrl(sermon);
      link.download = '';
      document.body.appendChild(link);
      link.click();
      link.remove();
      handleDeviceDownload(sermon);
    },
    [handleDeviceDownload],
  );

  const requireAuthForPreview = useCallback(() => {
    setIsPlaying(false);
    setPendingAuthAction({
      type: 'resume_playback',
      sermon: activeSermon || undefined,
      playlistId: activePlaylistId,
    });
    setAuthModalReason('preview_limit');
  }, [activeSermon, activePlaylistId]);

  const requireAuthForDownload = useCallback((sermon: Sermon) => {
    setPendingAuthAction({type: 'download', sermon});
    setAuthModalReason('download_gate');
  }, []);

  const requireAuthForOffline = useCallback((sermonsToSave: Sermon[]) => {
    if (sermonsToSave.length === 0) return;
    setPendingAuthAction({type: 'save_offline', sermons: sermonsToSave});
    setAuthModalReason('download_gate');
  }, []);

  const handleSaveOffline = useCallback(
    async (sermon: Sermon) => {
      if (!isAuthenticated) {
        requireAuthForOffline([sermon]);
        return;
      }
      const ok = await saveForOffline(sermon);
      if (ok) {
        recordMetric(sermon.id, 'download');
        showToast(`Saved "${sermon.title}" for offline listening`);
      }
    },
    [isAuthenticated, requireAuthForOffline, saveForOffline, recordMetric, showToast],
  );

  const handleSavePlaylistOffline = useCallback(
    async (tracksToSave: Sermon[]) => {
      if (tracksToSave.length === 0) return;
      if (!isAuthenticated) {
        requireAuthForOffline(tracksToSave);
        return;
      }
      for (const track of tracksToSave) {
        const ok = await saveForOffline(track);
        if (ok) {
          recordMetric(track.id, 'download');
        }
      }
      showToast(
        tracksToSave.length === 1
          ? `Saved "${tracksToSave[0].title}" for offline listening`
          : `Saved ${tracksToSave.length} playlist sermons for offline listening`,
      );
    },
    [isAuthenticated, requireAuthForOffline, saveForOffline, recordMetric, showToast],
  );

  const handleMemberAuthenticated = useCallback(async () => {
    const action = pendingAuthAction;
    setAuthModalReason(null);
    setPendingAuthAction(null);
    setGuestUsedSeconds(0);

    const currentUser = auth.currentUser;
    const firstName = currentUser?.displayName?.trim().split(/\s+/)[0] || '';
    showToast(firstName ? `Welcome, ${firstName}!` : 'Signed in to SGPC Media');

    if (!action) return;

    if (action.type === 'resume_playback') {
      if (action.sermon && activeSermon?.id !== action.sermon.id) {
        await startSermonPlayback(action.sermon, action.playlistId ?? null, true);
      } else if (activeSermon) {
        setIsPlaying(true);
      }
    } else if (action.type === 'download') {
      triggerProgrammaticDownload(action.sermon);
    } else if (action.type === 'save_offline') {
      for (const s of action.sermons) {
        const ok = await saveForOffline(s);
        if (ok) {
          recordMetric(s.id, 'download');
        }
      }
      if (action.sermons.length === 1) {
        showToast(`Saved "${action.sermons[0].title}" for offline listening`);
      } else {
        showToast(`Saved ${action.sermons.length} sermons for offline listening`);
      }
    }
  }, [
    pendingAuthAction,
    activeSermon,
    startSermonPlayback,
    triggerProgrammaticDownload,
    saveForOffline,
    recordMetric,
    showToast,
  ]);

  const handleSignOutMember = useCallback(async () => {
    setProfileMenuOpen(false);
    setIsPlaying(false);
    await signOutMember();
    showToast('Signed out of your member account');
  }, [signOutMember, showToast]);

  const handleShareApp = useCallback(async () => {
    const shareUrl = window.location.origin;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'SGPC Media — Saving Grace Pentecostal Church',
          text: 'Stream Sunday sermons online and download audio and video messages from Saving Grace Pentecostal Church.',
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Copied SGPC Media app link to clipboard');
    } catch {
      showToast('Unable to copy link on this browser.');
    }
  }, [showToast]);

  const handleDeleteSermon = useCallback(
    async (sermon: Sermon) => {
      if (!adminToken) return;
      try {
        const res = await fetch(`/api/sermons/${encodeURIComponent(sermon.id)}`, {
          method: 'DELETE',
          headers: {Authorization: `Bearer ${adminToken}`},
        });
        if (!res.ok) {
          const data = await res.json();
          showToast(data.error || 'Could not remove sermon.');
          return;
        }
        setSermons((prev) => prev.filter((s) => s.id !== sermon.id));
        if (detailSermon?.id === sermon.id) setDetailSermon(null);
        if (activeSermon?.id === sermon.id) {
          setActiveSermon(null);
          setActiveMediaUrl(null);
          setIsPlaying(false);
        }
        await removeFromOffline(sermon);
        showToast(`Removed "${sermon.title}" from archive`);
      } catch {
        showToast('Network error while deleting sermon.');
      }
    },
    [adminToken, detailSermon?.id, activeSermon?.id, removeFromOffline, showToast],
  );

  const handleShareSermon = useCallback(
    async (sermon: Sermon) => {
      const shareUrl = `${window.location.origin}/?sermon=${encodeURIComponent(sermon.id)}`;
      if (navigator.share) {
        try {
          await navigator.share({
            title: `${sermon.title} — SGPC Media`,
            text: `Listen to "${sermon.title}" by ${sermon.speaker} at Saving Grace Pentecostal Church`,
            url: shareUrl,
          });
          return;
        } catch {
          // Fallback to clipboard if user cancels or share fails
        }
      }
      try {
        await navigator.clipboard.writeText(shareUrl);
        showToast(`Copied link for "${sermon.title}"`);
      } catch {
        showToast('Unable to copy link on this browser.');
      }
    },
    [showToast],
  );

  if (isAdminRoute) {
    return (
      <AdminPortalPage
        adminToken={adminToken}
        onAdminTokenChange={setAdminToken}
        onNavigateHome={() => navigateTo('/')}
        onPublicSermonsRefresh={fetchSermons}
        servicesConfig={servicesConfig}
        onServicesConfigRefresh={fetchServicesSchedule}
      />
    );
  }

  return (
    <div className={`min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917] ${activeSermon ? 'pb-24' : ''}`}>
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#FBF9F5]/92 backdrop-blur-md border-b border-[#E6E0D6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-4 sm:gap-8">
          <a
            href="#top"
            className="flex items-center gap-2.5 font-serif text-lg sm:text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 group"
          >
            <img
              src="/assets/aistudio/church_logo_copy_2e301ace.png"
              alt="SGPC Logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full object-cover border border-[#D8D0C3] shadow-xs group-hover:scale-105 transition-transform"
            />
            <span className="hidden sm:inline">SGPC Media</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]">
            <a
              href="#sermons"
              className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sermons
            </a>
            <a
              href="#series"
              className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Series
            </a>
            <a
              href="#playlists"
              className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Playlists
            </a>
            <a
              href="#offline"
              className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Offline Library
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {user ? (
              <div className="relative" ref={profileMenuRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((prev) => !prev)}
                  aria-expanded={profileMenuOpen}
                  aria-haspopup="menu"
                  className="min-h-[40px] sm:min-h-[44px] px-2.5 sm:px-3.5 py-1.5 rounded-lg border border-[#D8D0C3] bg-white hover:bg-[#F3EFE8] text-[#1C1917] inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={user.displayName || 'Member'}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover border border-[#D8D0C3] shrink-0"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-[#1B4D3E] text-[#FBF9F5] text-xs font-semibold flex items-center justify-center shrink-0">
                      {(user.displayName || user.email || 'M').trim().charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="text-xs sm:text-sm font-medium max-w-[90px] sm:max-w-[130px] truncate">
                    {user.displayName?.trim().split(/\s+/)[0] ||
                      user.email?.split('@')[0] ||
                      'Member'}
                  </span>
                  <ChevronDown className="w-4 h-4 text-[#57534E] shrink-0" />
                </button>

                {profileMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 mt-2 w-64 rounded-xl bg-white border border-[#E6E0D6] shadow-xl p-2 z-50"
                  >
                    <div className="px-3 py-2.5 border-b border-[#EFEAE0]">
                      <p className="text-sm font-semibold text-[#1C1917] truncate">
                        {user.displayName || 'SGPC Member'}
                      </p>
                      <p className="text-xs text-[#78716C] truncate mt-0.5">{user.email}</p>
                    </div>
                    <div className="py-1">
                      <a
                        href="#playlists"
                        role="menuitem"
                        onClick={() => setProfileMenuOpen(false)}
                        className="min-h-[40px] px-3 py-2 rounded-lg text-sm text-[#1C1917] hover:bg-[#F3EFE8] flex items-center gap-2 transition-colors"
                      >
                        <ListMusic className="w-4 h-4 text-[#57534E]" />
                        <span>Your Playlists</span>
                      </a>
                      <a
                        href="#offline"
                        role="menuitem"
                        onClick={() => setProfileMenuOpen(false)}
                        className="min-h-[40px] px-3 py-2 rounded-lg text-sm text-[#1C1917] hover:bg-[#F3EFE8] flex items-center gap-2 transition-colors"
                      >
                        <HardDriveDownload className="w-4 h-4 text-[#57534E]" />
                        <span>Offline Library</span>
                      </a>
                    </div>
                    <div className="pt-1 border-t border-[#EFEAE0]">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={handleSignOutMember}
                        className="w-full min-h-[44px] px-3 py-2 rounded-lg text-sm font-medium text-[#9A3412] hover:bg-[#9A3412]/10 flex items-center gap-2 transition-colors cursor-pointer"
                      >
                        <LogOut className="w-4 h-4" />
                        <span>Sign Out</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <>
                <a
                  href="#offline"
                  className="hidden sm:inline-flex md:hidden min-h-[40px] sm:min-h-[44px] px-3 py-2 text-xs sm:text-sm font-medium text-[#1C1917] border border-[#D8D0C3] bg-white rounded-lg hover:bg-[#F3EFE8] transition-colors items-center whitespace-nowrap shrink-0"
                >
                  Offline Library
                </a>
                <button
                  type="button"
                  disabled={!authReady}
                  onClick={() => {
                    setPendingAuthAction(null);
                    setAuthModalReason('manual_signin');
                  }}
                  className="min-h-[40px] sm:min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-[#FBF9F5] bg-[#1B4D3E] rounded-lg hover:bg-[#143D31] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>Sign In</span>
                </button>
              </>
            )}

            {/* Three-Line Hamburger Menu Button */}
            <button
              type="button"
              onClick={() => setNavigationDrawerOpen(true)}
              aria-label="Open navigation menu"
              className="min-h-[40px] sm:min-h-[44px] min-w-[40px] sm:min-w-[44px] flex items-center justify-center rounded-lg border border-[#D8D0C3] bg-white hover:bg-[#F3EFE8] text-[#1C1917] transition-colors cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Featured Sermon */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-10">
          {featuredSermon ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-between py-1">
                <div>
                  <p className="text-xs uppercase tracking-widest text-[#78716C] font-medium">
                    {featuredSermon.featured ? 'Featured Sunday Message' : 'Latest Sunday Message'} ·{' '}
                    {formatDateReadable(featuredSermon.datePreached)}
                  </p>
                  <h1 className="mt-3 text-4xl sm:text-5xl font-serif font-semibold text-[#1C1917] leading-[1.08] max-w-xl">
                    {featuredSermon.title}
                  </h1>
                  <p className="mt-4 text-base text-[#44403C] leading-relaxed max-w-xl">
                    {featuredSermon.summary}
                  </p>

                  <div className="mt-6 flex items-center gap-3.5">
                    <img
                      src="/src/assets/images/pastor_portrait_main_1796378847163.jpg"
                      alt={featuredSermon.speaker}
                      referrerPolicy="no-referrer"
                      className="w-11 h-11 rounded-full object-cover border border-[#D8D0C3]"
                    />
                    <div>
                      <p className="text-sm font-semibold text-[#1C1917]">
                        {featuredSermon.speaker}
                      </p>
                      <p className="text-xs text-[#78716C]">
                        {featuredSermon.series} · {featuredSermon.scripture} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatDuration(featuredSermon.durationSeconds)}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handlePlayToggle(featuredSermon)}
                    className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#143D31] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {activeSermon?.id === featuredSermon.id && isPlaying ? (
                      <>
                        <Pause className="w-4 h-4" />
                        <span>Pause Stream</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" />
                        <span>Stream Sermon</span>
                      </>
                    )}
                  </button>

                  {isAuthenticated ? (
                    <a
                      href={getDownloadUrl(featuredSermon)}
                      download
                      onClick={() => handleDeviceDownload(featuredSermon)}
                      className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#D8D0C3] bg-white text-[#1C1917] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#F3EFE8] transition-colors whitespace-nowrap shrink-0"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download to Phone</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => requireAuthForDownload(featuredSermon)}
                      className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#D8D0C3] bg-white text-[#1C1917] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#F3EFE8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>Download to Phone</span>
                    </button>
                  )}

                  {isSavedOffline(featuredSermon.id) ? (
                    <button
                      type="button"
                      onClick={() => removeFromOffline(featuredSermon)}
                      className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#D8D0C3] bg-[#F3EFE8] text-[#1C1917] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#E8E2D6] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Check className="w-4 h-4 text-[#14532D]" />
                      <span>Saved Offline</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={savingIds[featuredSermon.id] !== undefined}
                      onClick={() => handleSaveOffline(featuredSermon)}
                      className="min-h-[44px] px-4 py-2.5 rounded-lg border border-[#D8D0C3] bg-white text-[#1C1917] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#F3EFE8] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                    >
                      <HardDriveDownload className="w-4 h-4" />
                      <span>
                        {savingIds[featuredSermon.id] !== undefined
                          ? `Saving ${savingIds[featuredSermon.id]}%`
                          : 'Save Offline'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[260px] sm:min-h-[340px] rounded-2xl overflow-hidden bg-[#EFEAE0] border border-[#E6E0D6]">
                  <img
                    src={featuredSermon.coverUrl}
                    alt={featuredSermon.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full lg:h-full object-cover"
                  />
                  <div className="absolute inset-x-0 bottom-0 p-5 bg-gradient-to-t from-black/80 via-black/40 to-transparent text-white flex items-end justify-between gap-4">
                    <div>
                      <p className="text-xs uppercase tracking-widest text-white/80">
                        Featured Scripture
                      </p>
                      <p className="text-lg font-serif font-medium mt-0.5">
                        {featuredSermon.scripture}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-[#E6E0D6] bg-white p-10 text-center">
              <h1 className="text-3xl font-serif font-semibold text-[#1C1917]">
                Saving Grace Pentecostal Church Sermon Archive
              </h1>
              <p className="mt-2 text-sm text-[#57534E]">
                Upload your first Sunday sermon to begin streaming and sharing with your congregation.
              </p>
            </div>
          )}

          {/* Operational Summary Strip */}
          <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 border-t border-b border-[#E6E0D6] py-5">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#78716C]">
                {servicesConfig?.headline || 'Days of Service'}
              </p>
              {servicesConfig?.services && servicesConfig.services.length > 0 ? (
                <div className="mt-1 space-y-0.5">
                  <p className="text-sm font-medium text-[#1C1917] truncate">
                    {servicesConfig.services.find((s) => !s.isMidweek)?.day || 'Sundays'}:{' '}
                    {servicesConfig.services.find((s) => !s.isMidweek)?.time || '9:00 AM & 11:00 AM'}
                  </p>
                  {servicesConfig.services.some((s) => s.isMidweek) && (
                    <p className="text-xs text-[#57534E] truncate">
                      Midweek: {servicesConfig.services.find((s) => s.isMidweek)?.day}{' '}
                      {servicesConfig.services.find((s) => s.isMidweek)?.time}
                    </p>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowServicesScheduleModal(true)}
                    className="text-xs text-[#1B4D3E] font-medium hover:underline inline-flex items-center gap-1 mt-0.5 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>View all service days ({servicesConfig.services.length})</span>
                  </button>
                </div>
              ) : (
                <p className="mt-1 text-sm font-medium text-[#1C1917]">
                  Sundays at 9:00 AM &amp; 11:00 AM
                </p>
              )}
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-[#78716C]">Archive Messages</p>
              <p className="mt-1 text-sm font-medium text-[#1C1917] font-mono tabular-nums">
                {displayedSourceSermons.length} sermons ready to stream
              </p>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest text-[#78716C]">Device Downloads</p>
              <p className="mt-1 text-sm font-medium text-[#1C1917] font-mono tabular-nums">
                {savedEntries.length} saved offline ({formatFileSize(totalOfflineBytes)})
              </p>
            </div>
            <div className="flex items-center sm:justify-end">
              <PWAInstallButton variant="secondary" />
            </div>
          </div>
        </section>

        {/* Series Spotlight Row */}
        <section id="series" className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#78716C]">Teaching Series</p>
              <h2 className="text-3xl font-serif font-semibold text-[#1C1917] mt-1">
                Browse by Sermon Series
              </h2>
            </div>
            {selectedSeries !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedSeries('all')}
                className="min-h-[44px] px-3 py-1.5 text-sm font-medium text-[#1B4D3E] hover:underline self-start sm:self-auto cursor-pointer"
              >
                Show all series
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
            {[
              {
                name: 'Gospel of John',
                subtitle: 'Word Made Flesh & Living Light',
                image: '/src/assets/images/series_gospel_john_1796378846777.jpg',
              },
              {
                name: 'Psalms of Ascent & Prayer',
                subtitle: 'Songs for Every Valley and Season',
                image: '/src/assets/images/series_psalms_prayer_1796378847439.jpg',
              },
              {
                name: 'The Common Table',
                subtitle: 'Hospitality, Fellowship & Acts 2',
                image: '/src/assets/images/series_community_table_1796378846738.jpg',
              },
            ].map((item) => {
              const count = displayedSourceSermons.filter((s) => s.series === item.name).length;
              const isSelected = selectedSeries === item.name;
              return (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => {
                    setSelectedSeries(isSelected ? 'all' : item.name);
                    document.getElementById('sermons')?.scrollIntoView({behavior: 'smooth'});
                  }}
                  className={`group text-left rounded-2xl overflow-hidden border transition-colors cursor-pointer bg-white ${
                    isSelected
                      ? 'border-[#1B4D3E] ring-2 ring-[#1B4D3E]/20'
                      : 'border-[#E6E0D6] hover:border-[#C7BEB0]'
                  }`}
                >
                  <div className="aspect-4/3 bg-[#EFEAE0] overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                    />
                  </div>
                  <div className="p-4">
                    <p className="text-xs text-[#78716C] font-mono tabular-nums">
                      {count} {count === 1 ? 'message' : 'messages'}
                    </p>
                    <h3 className="text-xl font-serif font-semibold text-[#1C1917] mt-1">
                      {item.name}
                    </h3>
                    <p className="text-sm text-[#57534E] mt-0.5">{item.subtitle}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main Sermon Archive */}
        <section id="sermons" className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-6">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#78716C]">Sermon Archive</p>
              <h2 className="text-3xl font-serif font-semibold text-[#1C1917] mt-1">
                Listen Online or Download
              </h2>
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap gap-3 w-full md:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search title, pastor, scripture..."
                  aria-label="Search sermons"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg bg-white border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                />
              </div>

              <div className="relative shrink-0">
                <select
                  value={sortOrder}
                  onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                  aria-label="Sort sermons"
                  className="w-full sm:w-auto min-h-[44px] appearance-none pl-3.5 pr-9 rounded-lg bg-white border border-[#D8D0C3] text-sm font-medium text-[#1C1917] focus:outline-none focus:border-[#1B4D3E] cursor-pointer"
                >
                  <option value="newest">Newest First</option>
                  <option value="oldest">Oldest First</option>
                  <option value="popular">Most Popular</option>
                </select>
                <ChevronDown className="w-4 h-4 text-[#57534E] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="flex items-center gap-1 p-1 bg-[#EFEAE0] rounded-lg overflow-x-auto">
                {(
                  [
                    {id: 'all', label: 'All'},
                    {id: 'offline', label: `Offline (${savedEntries.length})`},
                    {id: 'audio', label: 'Audio'},
                    {id: 'video', label: 'Video'},
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setMediaFilter(tab.id)}
                    className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mediaFilter === tab.id
                        ? 'bg-white text-[#1C1917] shadow-xs'
                        : 'text-[#57534E] hover:text-[#1C1917]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {seriesList.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-4 mb-2">
              <button
                type="button"
                onClick={() => setSelectedSeries('all')}
                className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedSeries === 'all'
                    ? 'bg-[#1B4D3E] text-[#FBF9F5]'
                    : 'bg-[#F3EFE8] text-[#44403C] hover:bg-[#E8E2D6]'
                }`}
              >
                All Series
              </button>
              {seriesList.map((seriesName) => (
                <button
                  key={seriesName}
                  type="button"
                  onClick={() =>
                    setSelectedSeries(selectedSeries === seriesName ? 'all' : seriesName)
                  }
                  className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedSeries === seriesName
                      ? 'bg-[#1B4D3E] text-[#FBF9F5]'
                      : 'bg-[#F3EFE8] text-[#44403C] hover:bg-[#E8E2D6]'
                  }`}
                >
                  {seriesName}
                </button>
              ))}
            </div>
          )}

          {offlineError && (
            <div className="mb-6 flex items-center justify-between gap-4 rounded-xl border border-[#9A3412]/30 bg-[#9A3412]/10 px-4 py-3 text-sm text-[#9A3412]">
              <span>{offlineError}</span>
              <button
                type="button"
                onClick={clearOfflineError}
                className="text-xs font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#E6E0D6] bg-white p-4 animate-pulse space-y-4"
                >
                  <div className="aspect-4/3 rounded-xl bg-[#EFEAE0]" />
                  <div className="h-4 w-2/3 rounded bg-[#EFEAE0]" />
                  <div className="h-6 w-full rounded bg-[#EFEAE0]" />
                </div>
              ))}
            </div>
          ) : loadError ? (
            <div className="rounded-2xl border border-[#E6E0D6] bg-white p-8 text-center">
              <p className="text-sm text-[#57534E]">{loadError}</p>
              <button
                type="button"
                onClick={fetchSermons}
                className="mt-4 min-h-[44px] px-5 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium cursor-pointer"
              >
                Try Again
              </button>
            </div>
          ) : filteredSermons.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E0D6] bg-white p-10 text-center">
              <p className="text-lg font-serif font-semibold text-[#1C1917]">
                No sermons match your filter
              </p>
              <p className="mt-1 text-sm text-[#57534E]">
                Try clearing your search or choosing another teaching series.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setMediaFilter('all');
                  setSelectedSeries('all');
                }}
                className="mt-4 min-h-[44px] px-4 py-2 rounded-lg border border-[#D8D0C3] text-sm font-medium text-[#1C1917] hover:bg-[#F3EFE8] cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredSermons.map((sermon) => {
                const active = activeSermon?.id === sermon.id;
                const saved = isSavedOffline(sermon.id);
                const savingPct = savingIds[sermon.id];

                return (
                  <article
                    key={sermon.id}
                    className={`rounded-2xl border bg-white overflow-hidden flex flex-col transition-colors ${
                      active ? 'border-[#1B4D3E]' : 'border-[#E6E0D6]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setDetailSermon(sermon)}
                      className="text-left group cursor-pointer"
                    >
                      <div className="aspect-4/3 bg-[#EFEAE0] overflow-hidden relative">
                        <img
                          src={sermon.coverUrl}
                          alt={sermon.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                        />
                        <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-black/75 text-white text-xs font-mono tabular-nums flex items-center gap-1.5">
                          {sermon.mediaType === 'video' ? (
                            <Video className="w-3.5 h-3.5" />
                          ) : (
                            <Headphones className="w-3.5 h-3.5" />
                          )}
                          <span>{formatDuration(sermon.durationSeconds)}</span>
                        </div>
                      </div>

                      <div className="p-5 pb-3">
                        <p className="text-xs text-[#78716C] truncate">
                          {sermon.series} · {sermon.scripture} ·{' '}
                          {formatDateReadable(sermon.datePreached)}
                        </p>
                        <h3 className="mt-1.5 text-2xl font-serif font-semibold text-[#1C1917] leading-snug group-hover:text-[#1B4D3E] transition-colors">
                          {sermon.title}
                        </h3>
                        <p className="mt-1 text-sm text-[#57534E]">
                          {sermon.speaker}{' '}
                          <span className="text-xs font-mono tabular-nums text-[#78716C]">
                            · {sermon.streams} streams
                          </span>
                        </p>
                        <p className="mt-2.5 text-sm text-[#44403C] line-clamp-2 leading-relaxed">
                          {sermon.summary}
                        </p>
                      </div>
                    </button>

                    <div className="mt-auto px-5 pb-5 pt-3 border-t border-[#F3EFE8] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handlePlayToggle(sermon)}
                        className="min-h-[44px] px-4 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#143D31] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {active && isPlaying ? (
                          <>
                            <Pause className="w-4 h-4" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" />
                            <span>Stream</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1">
                        {isAuthenticated ? (
                          <a
                            href={getDownloadUrl(sermon)}
                            download
                            onClick={() => handleDeviceDownload(sermon)}
                            title="Download file to device"
                            aria-label={`Download ${sermon.title} to mobile device`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[#E6E0D6] text-[#1C1917] hover:bg-[#F3EFE8] transition-colors"
                          >
                            <Download className="w-4 h-4" />
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => requireAuthForDownload(sermon)}
                            title="Sign in to download file to device"
                            aria-label={`Sign in to download ${sermon.title} to mobile device`}
                            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[#E6E0D6] text-[#1C1917] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                        )}

                        {saved ? (
                          <button
                            type="button"
                            onClick={() => removeFromOffline(sermon)}
                            title="Saved for offline playback — tap to remove"
                            aria-label={`Remove ${sermon.title} from offline library`}
                            className="min-h-[44px] px-3 flex items-center gap-1.5 rounded-lg border border-[#D8D0C3] bg-[#F3EFE8] text-xs font-medium text-[#14532D] hover:bg-[#E8E2D6] transition-colors cursor-pointer"
                          >
                            <Check className="w-4 h-4" />
                            <span>Offline</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={savingPct !== undefined}
                            onClick={() => handleSaveOffline(sermon)}
                            title="Save inside app for offline listening"
                            aria-label={`Save ${sermon.title} for offline playback`}
                            className="min-h-[44px] min-w-[44px] px-2.5 flex items-center justify-center gap-1 rounded-lg border border-[#E6E0D6] text-[#1C1917] hover:bg-[#F3EFE8] transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <HardDriveDownload className="w-4 h-4" />
                            {savingPct !== undefined && (
                              <span className="text-[11px] font-mono tabular-nums">
                                {savingPct}%
                              </span>
                            )}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setPlaylistPickerSermon(sermon)}
                          title={
                            isSermonInAnyPlaylist(sermon.id)
                              ? 'In a playlist — manage'
                              : 'Add to playlist'
                          }
                          aria-label={`Add ${sermon.title} to playlist`}
                          className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            isSermonInAnyPlaylist(sermon.id)
                              ? 'border-[#1B4D3E] bg-[#1B4D3E]/10 text-[#1B4D3E]'
                              : 'border-[#E6E0D6] text-[#57534E] hover:bg-[#F3EFE8]'
                          }`}
                        >
                          <ListPlus className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleShareSermon(sermon)}
                          title="Share sermon link"
                          aria-label={`Share ${sermon.title}`}
                          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg border border-[#E6E0D6] text-[#57534E] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Personal Playlists Section */}
        <section id="playlists" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 border-t border-[#E6E0D6]">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
            <div>
              <p className="text-xs uppercase tracking-widest text-[#78716C]">Personal Playlists</p>
              <h2 className="text-3xl font-serif font-semibold text-[#1C1917] mt-1">
                Your Sermon Playlists
              </h2>
              <p className="mt-1.5 text-sm text-[#44403C] max-w-2xl leading-relaxed">
                Group favorite messages for morning devotions, commutes, or small group study. Tap
                the Add to Playlist button right on the media player while listening to add any
                sermon.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowCreatePlaylistForm((prev) => !prev)}
              className="min-h-[44px] px-4 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium inline-flex items-center gap-2 hover:bg-[#143D31] transition-colors self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>New Playlist</span>
            </button>
          </div>

          {showCreatePlaylistForm && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const created = createPlaylist(newPlaylistName);
                if (created) {
                  setNewPlaylistName('');
                  setShowCreatePlaylistForm(false);
                  showToast(`Created playlist "${created.name}"`);
                }
              }}
              className="mb-6 rounded-2xl border border-[#E6E0D6] bg-white p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
            >
              <input
                type="text"
                required
                maxLength={80}
                value={newPlaylistName}
                onChange={(e) => setNewPlaylistName(e.target.value)}
                placeholder="Playlist name (e.g. Sunday Commute, Prayer & Psalms)"
                aria-label="New playlist name"
                className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
              />
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium hover:bg-[#143D31] transition-colors cursor-pointer"
                >
                  Create Playlist
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreatePlaylistForm(false);
                    setNewPlaylistName('');
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-lg border border-[#D8D0C3] text-sm font-medium text-[#44403C] hover:bg-[#F3EFE8] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}

          {playlists.length === 0 ? (
            <div className="rounded-2xl border border-[#E6E0D6] bg-white p-8 text-center">
              <ListMusic className="w-7 h-7 text-[#1B4D3E] mx-auto" />
              <p className="mt-3 text-lg font-serif font-semibold text-[#1C1917]">
                No personal playlists yet
              </p>
              <p className="mt-1 text-sm text-[#57534E] max-w-md mx-auto">
                Start playing any sermon and tap the Add to Playlist button in the player bar, or
                create a playlist above.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {playlists.map((playlist) => {
                const tracks = playlist.sermonIds
                  .map((id) => sermonMap.get(id))
                  .filter((s): s is Sermon => Boolean(s));
                const totalSeconds = tracks.reduce((sum, s) => sum + (s.durationSeconds || 0), 0);
                const isThisPlaylistPlaying =
                  activePlaylistId === playlist.id && activeSermon !== null && isPlaying;
                const isRenaming = renamingPlaylistId === playlist.id;
                const uncachedTracks = tracks.filter((s) => !isSavedOffline(s.id));

                return (
                  <div
                    key={playlist.id}
                    className="rounded-2xl border border-[#E6E0D6] bg-white overflow-hidden flex flex-col"
                  >
                    <div className="p-5 border-b border-[#E6E0D6] space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {isRenaming ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                renamePlaylist(playlist.id, renamePlaylistDraft);
                                setRenamingPlaylistId(null);
                              }}
                              className="flex items-center gap-2"
                            >
                              <input
                                type="text"
                                required
                                maxLength={80}
                                value={renamePlaylistDraft}
                                onChange={(e) => setRenamePlaylistDraft(e.target.value)}
                                aria-label="Rename playlist"
                                className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                              />
                              <button
                                type="submit"
                                className="min-h-[40px] px-3 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-xs font-medium cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingPlaylistId(null)}
                                className="min-h-[40px] px-2.5 rounded-lg border border-[#D8D0C3] text-xs text-[#44403C] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </form>
                          ) : (
                            <>
                              <h3 className="text-2xl font-serif font-semibold text-[#1C1917] truncate">
                                {playlist.name}
                              </h3>
                              <p className="text-xs font-mono tabular-nums text-[#78716C] mt-1">
                                {tracks.length} {tracks.length === 1 ? 'sermon' : 'sermons'}
                                {totalSeconds > 0 ? ` · ${formatDuration(totalSeconds)} total` : ''}
                              </p>
                            </>
                          )}
                        </div>

                        {!isRenaming && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingPlaylistId(playlist.id);
                                setRenamePlaylistDraft(playlist.name);
                              }}
                              aria-label={`Rename ${playlist.name}`}
                              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#F3EFE8] cursor-pointer"
                            >
                              <Pencil className="w-4 h-4" />
                            </button>
                            {confirmDeletePlaylistId === playlist.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    deletePlaylist(playlist.id);
                                    if (activePlaylistId === playlist.id) {
                                      setActivePlaylistId(null);
                                    }
                                    setConfirmDeletePlaylistId(null);
                                    showToast(`Deleted playlist "${playlist.name}"`);
                                  }}
                                  className="min-h-[36px] px-2.5 rounded-md bg-[#9A3412] text-white text-xs font-medium cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePlaylistId(null)}
                                  className="min-h-[36px] px-2 rounded-md border border-[#D8D0C3] text-xs text-[#44403C] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeletePlaylistId(playlist.id)}
                                aria-label={`Delete ${playlist.name}`}
                                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#78716C] hover:text-[#9A3412] hover:bg-[#9A3412]/10 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {tracks.length > 0 && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => handlePlayPlaylist(playlist)}
                            className="min-h-[44px] px-4 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-xs font-medium inline-flex items-center gap-2 hover:bg-[#143D31] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          >
                            {isThisPlaylistPlaying ? (
                              <>
                                <Pause className="w-4 h-4" />
                                <span>Pause Playlist</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-4 h-4" />
                                <span>Play All</span>
                              </>
                            )}
                          </button>

                          {uncachedTracks.length > 0 && (
                            <button
                              type="button"
                              onClick={() => void handleSavePlaylistOffline(uncachedTracks)}
                              className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#D8D0C3] text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              <HardDriveDownload className="w-4 h-4" />
                              <span>Save All Offline ({uncachedTracks.length})</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>

                    {tracks.length === 0 ? (
                      <div className="p-5 text-sm text-[#57534E]">
                        This playlist is empty. Tap the playlist icon on any sermon or in the media
                        player to add messages here.
                      </div>
                    ) : (
                      <div className="divide-y divide-[#F3EFE8]">
                        {tracks.map((sermon, idx) => {
                          const trackActive =
                            activeSermon?.id === sermon.id && activePlaylistId === playlist.id;
                          return (
                            <div
                              key={sermon.id}
                              className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FBF9F5]"
                            >
                              <button
                                type="button"
                                onClick={() => handlePlayPlaylist(playlist, sermon)}
                                className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                              >
                                <span className="w-5 text-xs font-mono tabular-nums text-[#78716C] shrink-0">
                                  {idx + 1}.
                                </span>
                                <img
                                  src={sermon.coverUrl}
                                  alt={sermon.title}
                                  referrerPolicy="no-referrer"
                                  className="w-10 h-10 rounded-lg object-cover border border-[#E6E0D6] shrink-0"
                                />
                                <div className="min-w-0">
                                  <p
                                    className={`text-sm font-medium truncate ${
                                      trackActive ? 'text-[#1B4D3E]' : 'text-[#1C1917]'
                                    }`}
                                  >
                                    {sermon.title}
                                  </p>
                                  <p className="text-xs text-[#78716C] truncate">
                                    {sermon.speaker} ·{' '}
                                    <span className="font-mono tabular-nums">
                                      {formatDuration(sermon.durationSeconds)}
                                    </span>
                                  </p>
                                </div>
                              </button>

                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handlePlayPlaylist(playlist, sermon)}
                                  aria-label={
                                    trackActive && isPlaying
                                      ? `Pause ${sermon.title}`
                                      : `Play ${sermon.title}`
                                  }
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#1B4D3E] hover:bg-[#EFEAE0] cursor-pointer"
                                >
                                  {trackActive && isPlaying ? (
                                    <Pause className="w-4 h-4" />
                                  ) : (
                                    <Play className="w-4 h-4" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    removeSermonFromPlaylist(playlist.id, sermon.id);
                                    showToast(
                                      `Removed "${sermon.title}" from "${playlist.name}"`,
                                    );
                                  }}
                                  aria-label={`Remove ${sermon.title} from ${playlist.name}`}
                                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#78716C] hover:text-[#9A3412] hover:bg-[#9A3412]/10 cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Mobile Offline Library Section */}
        <section id="offline" className="max-w-6xl mx-auto px-4 sm:px-6 py-10">
          <div className="rounded-2xl border border-[#E6E0D6] bg-[#F3EFE8]/70 p-6 sm:p-8">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-widest text-[#78716C]">
                  Mobile Offline Access
                </p>
                <h2 className="text-3xl font-serif font-semibold text-[#1C1917] mt-1">
                  Your Offline Sermon Library
                </h2>
                <p className="mt-1.5 text-sm text-[#44403C] max-w-2xl leading-relaxed">
                  Save messages directly inside the SGPC Media mobile app for commutes and
                  areas without signal, or use Download to save the audio or video file straight to
                  your phone’s storage.
                </p>
              </div>
              <div className="shrink-0">
                <PWAInstallButton variant="primary" />
              </div>
            </div>

            {savedEntries.length === 0 ? (
              <div className="mt-6 rounded-xl border border-[#E6E0D6] bg-white p-6 text-sm text-[#57534E]">
                No sermons are cached for offline playback yet. Tap the save-offline icon on any
                message above to keep it ready on your device.
              </div>
            ) : (
              <div className="mt-6 divide-y divide-[#E6E0D6] rounded-xl border border-[#E6E0D6] bg-white overflow-hidden">
                {savedEntries.map(({sermon}) => (
                  <div
                    key={sermon.id}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <img
                        src={sermon.coverUrl}
                        alt={sermon.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover border border-[#E6E0D6] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-base font-serif font-semibold text-[#1C1917] truncate">
                          {sermon.title}
                        </p>
                        <p className="text-xs text-[#57534E] truncate">
                          {sermon.speaker} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatDuration(sermon.durationSeconds)} ·{' '}
                            {formatFileSize(sermon.fileSizeBytes)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handlePlayToggle(sermon)}
                        className="min-h-[44px] px-4 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#143D31] transition-colors cursor-pointer"
                      >
                        {activeSermon?.id === sermon.id && isPlaying ? (
                          <>
                            <Pause className="w-4 h-4" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-4 h-4" />
                            <span>Play Offline</span>
                          </>
                        )}
                      </button>

                      {isAuthenticated ? (
                        <a
                          href={getDownloadUrl(sermon)}
                          download
                          onClick={() => handleDeviceDownload(sermon)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#D8D0C3] text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Download className="w-4 h-4" />
                          <span>Export File</span>
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => requireAuthForDownload(sermon)}
                          className="min-h-[44px] px-3.5 py-2 rounded-lg border border-[#D8D0C3] text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          <span>Export File</span>
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => removeFromOffline(sermon)}
                        aria-label={`Remove ${sermon.title} from offline library`}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#78716C] hover:text-[#9A3412] hover:bg-[#9A3412]/10 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Pastoral Note & About Section */}
        <section id="about" className="max-w-6xl mx-auto px-4 sm:px-6 py-10 border-t border-[#E6E0D6]">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            <div className="md:col-span-4">
              <div className="aspect-square max-w-xs rounded-2xl overflow-hidden bg-[#EFEAE0] border border-[#E6E0D6]">
                <img
                  src="/src/assets/images/pastor_portrait_main_1796378847163.jpg"
                  alt="Pastor Nathaniel Brooks"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="md:col-span-8 max-w-2xl">
              <p className="text-xs uppercase tracking-widest text-[#78716C]">
                Our Church Media Ministry
              </p>
              <h2 className="mt-2 text-3xl font-serif font-semibold text-[#1C1917]">
                Carry the Sunday Word Into Your Week
              </h2>
              <p className="mt-3 text-base text-[#44403C] leading-relaxed">
                Whether you missed a Sunday gathering, want to revisit a Scripture passage with your
                small group, or listen on your morning commute without using mobile data, every
                sermon taught at Saving Grace Pentecostal Church is archived here for immediate streaming and mobile
                download.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-4 text-sm text-[#57534E]">
                <span>Pastor Nathaniel Brooks</span>
                <span aria-hidden="true">·</span>
                <span>Saving Grace Pentecostal Church</span>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E6E0D6] py-6 px-4 sm:px-6 text-xs text-[#78716C]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <span>SGPC Media · Saving Grace Pentecostal Church</span>
          <div className="flex flex-wrap items-center gap-3 sm:gap-5">
            <a href="#sermons" className="min-h-[44px] inline-flex items-center px-1.5 hover:text-[#1C1917]">
              Sermons
            </a>
            <a href="#series" className="min-h-[44px] inline-flex items-center px-1.5 hover:text-[#1C1917]">
              Series
            </a>
            <a href="#playlists" className="min-h-[44px] inline-flex items-center px-1.5 hover:text-[#1C1917]">
              Playlists
            </a>
            <a href="#offline" className="min-h-[44px] inline-flex items-center px-1.5 hover:text-[#1C1917]">
              Offline Library
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/admin');
              }}
              className="min-h-[44px] inline-flex items-center px-2 font-medium text-[#1C1917] hover:underline underline-offset-4 cursor-pointer"
            >
              Admin
            </a>
          </div>
        </div>
      </footer>

      {/* Offline Connectivity Banner */}
      {!isOnline && (
        <div className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-lg bg-[#1C1917] px-3.5 py-2 text-xs font-medium text-[#FBF9F5] shadow-lg">
          <WifiOff className="w-4 h-4 text-[#D9B98C]" />
          <span>Offline Mode — Saved sermons remain playable</span>
        </div>
      )}

      {/* Action Confirmation Toast */}
      {toastMessage && (
        <div
          role="status"
          className="fixed bottom-20 right-4 z-[70] rounded-lg bg-[#1B4D3E] px-4 py-2.5 text-xs font-medium text-[#FBF9F5] shadow-lg"
        >
          {toastMessage}
        </div>
      )}

      <SermonPlayer
        sermon={activeSermon}
        mediaSourceUrl={activeMediaUrl}
        isOfflineSource={isOfflinePlayback}
        isPlaying={isPlaying}
        isInPlaylist={activeSermon ? isSermonInAnyPlaylist(activeSermon.id) : false}
        isAuthenticated={isAuthenticated}
        guestPreviewLimitSeconds={GUEST_PREVIEW_LIMIT_SECONDS}
        guestRemainingSeconds={guestRemainingSeconds}
        isPreviewLocked={isPreviewLocked}
        activePlaylistName={activePlaylist?.name || null}
        queuePosition={
          activePlaylist && activeQueueIndex !== -1
            ? {index: activeQueueIndex, total: activePlaylistSermons.length}
            : null
        }
        onPlayStateChange={setIsPlaying}
        onDownload={handleDeviceDownload}
        onRequireAuthForPreview={requireAuthForPreview}
        onRequireAuthForDownload={requireAuthForDownload}
        onOpenAddToPlaylist={(sermon) => setPlaylistPickerSermon(sermon)}
        onPrevTrack={
          activePlaylist && activeQueueIndex > 0 ? handlePrevPlaylistTrack : undefined
        }
        onNextTrack={
          activePlaylist &&
          activeQueueIndex !== -1 &&
          activeQueueIndex + 1 < activePlaylistSermons.length
            ? handleNextPlaylistTrack
            : undefined
        }
        onTrackEnded={handleTrackEnded}
        onClose={() => {
          setIsPlaying(false);
          setActiveSermon(null);
          setActiveMediaUrl(null);
          setActivePlaylistId(null);
        }}
      />

      <SermonDetailModal
        sermon={detailSermon}
        isActive={activeSermon?.id === detailSermon?.id}
        isPlaying={isPlaying}
        isSavedOffline={detailSermon ? isSavedOffline(detailSermon.id) : false}
        isInPlaylist={detailSermon ? isSermonInAnyPlaylist(detailSermon.id) : false}
        isAuthenticated={isAuthenticated}
        savingProgress={detailSermon ? savingIds[detailSermon.id] : undefined}
        isAdmin={false}
        onClose={() => setDetailSermon(null)}
        onPlayToggle={handlePlayToggle}
        onDownloadDevice={handleDeviceDownload}
        onRequireAuthForDownload={requireAuthForDownload}
        onSaveOffline={handleSaveOffline}
        onRemoveOffline={removeFromOffline}
        onAddToPlaylist={(sermon) => setPlaylistPickerSermon(sermon)}
        onDeleteSermon={handleDeleteSermon}
        onShare={handleShareSermon}
      />

      <AddToPlaylistModal
        sermon={playlistPickerSermon}
        playlists={playlists}
        onClose={() => setPlaylistPickerSermon(null)}
        onToggleSermon={(playlist, sermon) => {
          const added = toggleSermonInPlaylist(playlist.id, sermon.id);
          showToast(
            added
              ? `Added "${sermon.title}" to "${playlist.name}"`
              : `Removed "${sermon.title}" from "${playlist.name}"`,
          );
        }}
        onCreateAndAdd={(name, sermon) => {
          const created = createPlaylist(name, sermon.id);
          if (created) {
            showToast(`Created "${created.name}" and added "${sermon.title}"`);
          }
        }}
      />

      <MemberAuthModal
        open={authModalReason !== null}
        reason={authModalReason}
        sermonTitle={activeSermon?.title || null}
        onClose={() => {
          setAuthModalReason(null);
          setPendingAuthAction(null);
        }}
        onAuthenticated={() => void handleMemberAuthenticated()}
      />

      <NavigationDrawer
        open={navigationDrawerOpen}
        user={user}
        authReady={authReady}
        savedCount={savedEntries.length}
        onClose={() => setNavigationDrawerOpen(false)}
        onOpenSignIn={() => {
          setPendingAuthAction(null);
          setAuthModalReason('manual_signin');
        }}
        onSignOut={() => void handleSignOutMember()}
        onNavigateAdmin={() => navigateTo('/admin')}
        onShareApp={() => void handleShareApp()}
        onOpenDaysOfService={() => setShowServicesScheduleModal(true)}
      />

      <DaysOfServiceModal
        isOpen={showServicesScheduleModal}
        onClose={() => setShowServicesScheduleModal(false)}
        config={servicesConfig}
      />
    </div>
  );
}
