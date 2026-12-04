import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Calendar,
  Download,
  Eye,
  EyeOff,
  Headphones,
  KeyRound,
  Lock,
  LogOut,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  Video,
} from 'lucide-react';
import {
  formatDateReadable,
  formatDuration,
  formatFileSize,
  getStreamUrl,
  type AdminStatus,
  type Sermon,
  type ChurchServiceScheduleItem,
  type ChurchServicesConfig,
} from '../types';

interface AdminPortalPageProps {
  adminToken: string | null;
  onAdminTokenChange: (token: string | null) => void;
  onNavigateHome: () => void;
  onPublicSermonsRefresh: () => void;
  servicesConfig?: ChurchServicesConfig | null;
  onServicesConfigRefresh?: () => void;
}

type AdminFilter = 'all' | 'published' | 'drafts';

const PRESET_COVERS = [
  {
    label: 'Sanctuary Light',
    url: '/src/assets/images/sermon_hero_sanctuary_1796378846067.jpg',
  },
  {
    label: 'Scripture Study',
    url: '/src/assets/images/series_gospel_john_1796378846777.jpg',
  },
  {
    label: 'Psalms Dawn',
    url: '/src/assets/images/series_psalms_prayer_1796378847439.jpg',
  },
  {
    label: 'Fellowship Table',
    url: '/src/assets/images/series_community_table_1796378846738.jpg',
  },
];

async function probeMediaDuration(file: File): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith('video/') || /\.(mp4|webm|mov)$/i.test(file.name);
    const el = document.createElement(isVideo ? 'video' : 'audio');
    el.preload = 'metadata';
    el.onloadedmetadata = () => {
      const dur = Number.isFinite(el.duration) ? Math.round(el.duration) : 0;
      URL.revokeObjectURL(url);
      resolve(dur);
    };
    el.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(0);
    };
    el.src = url;
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const AdminPortalPage: React.FC<AdminPortalPageProps> = ({
  adminToken,
  onAdminTokenChange,
  onNavigateHome,
  onPublicSermonsRefresh,
  servicesConfig: propServicesConfig,
  onServicesConfigRefresh,
}) => {
  const [adminStatus, setAdminStatus] = useState<AdminStatus | null>(null);
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [adminSermons, setAdminSermons] = useState<Sermon[]>([]);
  const [loadingSermons, setLoadingSermons] = useState(false);

  // Upload & Edit form state
  const [editingSermon, setEditingSermon] = useState<Sermon | null>(null);
  const [title, setTitle] = useState('');
  const [speaker, setSpeaker] = useState('Pastor Nathaniel Brooks');
  const [series, setSeries] = useState('Sunday Worship');
  const [scripture, setScripture] = useState('');
  const [datePreached, setDatePreached] = useState(() => new Date().toISOString().slice(0, 10));
  const [summary, setSummary] = useState('');
  const [presetCover, setPresetCover] = useState(PRESET_COVERS[0].url);
  const [mediaFile, setMediaFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [detectedDuration, setDetectedDuration] = useState(0);
  const [publishNow, setPublishNow] = useState(true);
  const [pinFeatured, setPinFeatured] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  // Archive management & preview state
  const [adminSearch, setAdminSearch] = useState('');
  const [adminFilter, setAdminFilter] = useState<AdminFilter>('all');
  const [previewSermon, setPreviewSermon] = useState<Sermon | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);

  // Passcode change state
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [confirmNewPasscode, setConfirmNewPasscode] = useState('');
  const [passcodeMessage, setPasscodeMessage] = useState<{type: 'ok' | 'err'; text: string} | null>(
    null,
  );
  const [changingPasscode, setChangingPasscode] = useState(false);

  // Days of service schedule state
  const [servicesConfig, setServicesConfig] = useState<ChurchServicesConfig>({
    headline: propServicesConfig?.headline || 'Days of Service',
    notice: propServicesConfig?.notice || '',
    services: propServicesConfig?.services || [],
    updatedAt: propServicesConfig?.updatedAt || '',
  });
  const [savingServices, setSavingServices] = useState(false);
  const [servicesMsg, setServicesMsg] = useState<{type: 'ok' | 'err'; text: string} | null>(null);

  const fetchServicesConfig = useCallback(async () => {
    try {
      const res = await fetch('/api/services');
      if (res.ok) {
        const data = await res.json();
        setServicesConfig(data);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (propServicesConfig) {
      setServicesConfig(propServicesConfig);
    }
  }, [propServicesConfig]);

  const handleAddServiceItem = () => {
    setServicesConfig((prev) => ({
      ...prev,
      services: [
        ...prev.services,
        {
          id: `srv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: '',
          day: '',
          time: '',
          description: '',
          isMidweek: false,
        },
      ],
    }));
  };

  const handleRemoveServiceItem = (id: string) => {
    setServicesConfig((prev) => ({
      ...prev,
      services: prev.services.filter((s) => s.id !== id),
    }));
  };

  const handleUpdateServiceItem = (
    id: string,
    field: keyof ChurchServiceScheduleItem,
    value: any,
  ) => {
    setServicesConfig((prev) => ({
      ...prev,
      services: prev.services.map((s) => (s.id === id ? {...s, [field]: value} : s)),
    }));
  };

  const handleSaveServices = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setSavingServices(true);
    setServicesMsg(null);
    try {
      const res = await fetch('/api/admin/services', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(servicesConfig),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 401) onAdminTokenChange(null);
        setServicesMsg({type: 'err', text: data.error || 'Failed to save services schedule.'});
        return;
      }
      setServicesConfig(data.config);
      setServicesMsg({type: 'ok', text: 'Days of service schedule updated successfully.'});
      onServicesConfigRefresh?.();
    } catch {
      setServicesMsg({type: 'err', text: 'Network error while saving services schedule.'});
    } finally {
      setSavingServices(false);
    }
  };

  useEffect(() => {
    if (adminToken) {
      fetchServicesConfig();
    }
  }, [adminToken, fetchServicesConfig]);

  const fetchAdminSermons = useCallback(async (token: string) => {
    setLoadingSermons(true);
    try {
      const res = await fetch('/api/admin/sermons', {
        headers: {Authorization: `Bearer ${token}`},
      });
      if (res.ok) {
        const data = await res.json();
        setAdminSermons(Array.isArray(data.sermons) ? data.sermons : []);
      }
    } finally {
      setLoadingSermons(false);
    }
  }, []);

  useEffect(() => {
    setAuthError(null);
    fetch('/api/admin/status', {
      headers: adminToken ? {Authorization: `Bearer ${adminToken}`} : {},
    })
      .then((r) => r.json())
      .then((data: AdminStatus) => {
        setAdminStatus(data);
        if (adminToken && !data.authenticated) {
          onAdminTokenChange(null);
        } else if (adminToken && data.authenticated) {
          fetchAdminSermons(adminToken);
        }
      })
      .catch(() => {
        setAuthError('Unable to reach server.');
      });
  }, [adminToken, onAdminTokenChange, fetchAdminSermons]);

  const resetForm = useCallback(() => {
    setEditingSermon(null);
    setTitle('');
    setSpeaker('Pastor Nathaniel Brooks');
    setSeries('Sunday Worship');
    setScripture('');
    setDatePreached(new Date().toISOString().slice(0, 10));
    setSummary('');
    setPresetCover(PRESET_COVERS[0].url);
    setMediaFile(null);
    setCoverFile(null);
    setDetectedDuration(0);
    setPublishNow(true);
    setPinFeatured(false);
    setFormError(null);
  }, []);

  const startEditing = (sermon: Sermon) => {
    setEditingSermon(sermon);
    setTitle(sermon.title);
    setSpeaker(sermon.speaker);
    setSeries(sermon.series);
    setScripture(sermon.scripture);
    setDatePreached(sermon.datePreached);
    setSummary(sermon.summary);
    setPresetCover(
      PRESET_COVERS.some((p) => p.url === sermon.coverUrl) ? sermon.coverUrl : PRESET_COVERS[0].url,
    );
    setCoverFile(null);
    setMediaFile(null);
    setPublishNow(sermon.published !== false);
    setPinFeatured(Boolean(sermon.featured));
    setFormError(null);
    setFormSuccess(null);
    document.getElementById('upload')?.scrollIntoView({behavior: 'smooth'});
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint = adminStatus?.needsClaim ? '/api/admin/claim' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({passcode}),
      });
      const data = await res.json();
      if (!res.ok) {
        setAuthError(data.error || 'Authentication failed.');
        return;
      }
      onAdminTokenChange(data.token);
      setPasscode('');
      setAdminStatus((prev) => ({
        configured: true,
        needsClaim: false,
        authenticated: true,
        envConfigured: prev?.envConfigured,
        hasCustomPasscode: prev?.hasCustomPasscode,
      }));
    } catch {
      setAuthError('Network error while signing in.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleMediaPick = async (file: File | null) => {
    setMediaFile(file);
    setFormError(null);
    setFormSuccess(null);
    if (file) {
      const dur = await probeMediaDuration(file);
      setDetectedDuration(dur);
    } else {
      setDetectedDuration(0);
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setFormError(null);
    setFormSuccess(null);

    if (editingSermon) {
      setSavingEdit(true);
      try {
        const formData = new FormData();
        formData.append('title', title);
        formData.append('speaker', speaker);
        formData.append('series', series);
        formData.append('scripture', scripture);
        formData.append('datePreached', datePreached);
        formData.append('summary', summary);
        formData.append('published', String(publishNow));
        formData.append('featured', String(pinFeatured));
        if (coverFile) {
          formData.append('cover', coverFile);
        } else {
          formData.append('presetCover', presetCover);
        }

        const res = await fetch(`/api/sermons/${encodeURIComponent(editingSermon.id)}`, {
          method: 'PATCH',
          headers: {Authorization: `Bearer ${adminToken}`},
          body: formData,
        });
        const data = await res.json();
        if (!res.ok) {
          if (res.status === 401) onAdminTokenChange(null);
          setFormError(data.error || 'Could not save sermon updates.');
          return;
        }
        await fetchAdminSermons(adminToken);
        onPublicSermonsRefresh();
        const savedTitle = data.sermon?.title || title;
        resetForm();
        setFormSuccess(`Updated "${savedTitle}".`);
      } catch {
        setFormError('Network error while updating sermon.');
      } finally {
        setSavingEdit(false);
      }
      return;
    }

    if (!mediaFile) {
      setFormError('Please choose an audio or video sermon file.');
      return;
    }

    setUploadProgress(0);
    const formData = new FormData();
    formData.append('media', mediaFile);
    if (coverFile) {
      formData.append('cover', coverFile);
    }
    formData.append('title', title);
    formData.append('speaker', speaker);
    formData.append('series', series);
    formData.append('scripture', scripture);
    formData.append('datePreached', datePreached);
    formData.append('summary', summary);
    formData.append('presetCover', presetCover);
    formData.append('durationSeconds', String(detectedDuration));
    formData.append('published', String(publishNow));
    formData.append('featured', String(pinFeatured));

    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/sermons');
    xhr.setRequestHeader('Authorization', `Bearer ${adminToken}`);

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) {
        setUploadProgress(Math.round((evt.loaded / evt.total) * 100));
      }
    };

    xhr.onload = async () => {
      setUploadProgress(null);
      try {
        const data = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300 && data.sermon) {
          const uploadedTitle = data.sermon.title;
          resetForm();
          setFormSuccess(
            publishNow
              ? `"${uploadedTitle}" is now live for church members.`
              : `"${uploadedTitle}" was saved as a draft.`,
          );
          await fetchAdminSermons(adminToken);
          onPublicSermonsRefresh();
        } else {
          if (xhr.status === 401) onAdminTokenChange(null);
          setFormError(data.error || 'Upload failed.');
        }
      } catch {
        setFormError('Unexpected server response.');
      }
    };

    xhr.onerror = () => {
      setUploadProgress(null);
      setFormError('Upload failed due to a network interruption.');
    };

    xhr.send(formData);
  };

  const handleToggleFeatured = async (sermon: Sermon) => {
    if (!adminToken) return;
    setActionBusyId(sermon.id);
    try {
      const res = await fetch(`/api/sermons/${encodeURIComponent(sermon.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({featured: !sermon.featured}),
      });
      if (res.ok) {
        await fetchAdminSermons(adminToken);
        onPublicSermonsRefresh();
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleTogglePublished = async (sermon: Sermon) => {
    if (!adminToken) return;
    setActionBusyId(sermon.id);
    try {
      const nextPublished = sermon.published === false;
      const res = await fetch(`/api/sermons/${encodeURIComponent(sermon.id)}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({published: nextPublished}),
      });
      if (res.ok) {
        await fetchAdminSermons(adminToken);
        onPublicSermonsRefresh();
      }
    } finally {
      setActionBusyId(null);
    }
  };

  const handleConfirmDelete = async (sermon: Sermon) => {
    if (!adminToken) return;
    setDeletingId(sermon.id);
    try {
      const res = await fetch(`/api/sermons/${encodeURIComponent(sermon.id)}`, {
        method: 'DELETE',
        headers: {Authorization: `Bearer ${adminToken}`},
      });
      if (res.ok) {
        setConfirmDeleteId(null);
        if (previewSermon?.id === sermon.id) setPreviewSermon(null);
        if (editingSermon?.id === sermon.id) resetForm();
        await fetchAdminSermons(adminToken);
        onPublicSermonsRefresh();
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handlePasscodeChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setPasscodeMessage(null);

    if (newPasscode !== confirmNewPasscode) {
      setPasscodeMessage({type: 'err', text: 'New passcodes do not match.'});
      return;
    }

    setChangingPasscode(true);
    try {
      const res = await fetch('/api/admin/passcode', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({currentPasscode, newPasscode}),
      });
      const data = await res.json();
      if (!res.ok) {
        setPasscodeMessage({type: 'err', text: data.error || 'Could not update passcode.'});
        return;
      }
      if (data.token) {
        onAdminTokenChange(data.token);
      }
      setAdminStatus((prev) =>
        prev
          ? {...prev, hasCustomPasscode: true}
          : {configured: true, needsClaim: false, authenticated: true, hasCustomPasscode: true},
      );
      setCurrentPasscode('');
      setNewPasscode('');
      setConfirmNewPasscode('');
      setPasscodeMessage({type: 'ok', text: 'Media team passcode updated.'});
    } catch {
      setPasscodeMessage({type: 'err', text: 'Network error while updating passcode.'});
    } finally {
      setChangingPasscode(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      'Title',
      'Speaker',
      'Series',
      'Scripture',
      'Date Preached',
      'Media Type',
      'Duration (s)',
      'File Size (bytes)',
      'Streams',
      'Downloads',
      'Status',
      'Featured',
    ];
    const rows = adminSermons.map((s) => [
      escapeCsvCell(s.title),
      escapeCsvCell(s.speaker),
      escapeCsvCell(s.series),
      escapeCsvCell(s.scripture),
      escapeCsvCell(s.datePreached),
      escapeCsvCell(s.mediaType),
      escapeCsvCell(s.durationSeconds),
      escapeCsvCell(s.fileSizeBytes),
      escapeCsvCell(s.streams),
      escapeCsvCell(s.downloads),
      escapeCsvCell(s.published === false ? 'Draft' : 'Published'),
      escapeCsvCell(s.featured ? 'Yes' : 'No'),
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], {type: 'text/csv;charset=utf-8;'});
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sgpc-media-archive-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const metrics = useMemo(() => {
    let totalStreams = 0;
    let totalDownloads = 0;
    let totalBytes = 0;
    let publishedCount = 0;
    let draftCount = 0;
    let topSermon: Sermon | null = null;

    for (const s of adminSermons) {
      totalStreams += s.streams || 0;
      totalDownloads += s.downloads || 0;
      totalBytes += s.fileSizeBytes || 0;
      if (s.published === false) {
        draftCount += 1;
      } else {
        publishedCount += 1;
      }
      if (!topSermon || s.streams > topSermon.streams) {
        topSermon = s;
      }
    }

    return {
      totalStreams,
      totalDownloads,
      totalBytes,
      publishedCount,
      draftCount,
      topSermon,
    };
  }, [adminSermons]);

  const filteredAdminSermons = useMemo(() => {
    const q = adminSearch.trim().toLowerCase();
    return adminSermons.filter((s) => {
      if (adminFilter === 'published' && s.published === false) return false;
      if (adminFilter === 'drafts' && s.published !== false) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.speaker.toLowerCase().includes(q) ||
        s.series.toLowerCase().includes(q) ||
        s.scripture.toLowerCase().includes(q)
      );
    });
  }, [adminSermons, adminSearch, adminFilter]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917]">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-[#FBF9F5]/92 backdrop-blur-md border-b border-[#E6E0D6]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="flex items-center gap-2.5 font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity"
          >
            <img
              src="/assets/aistudio/church_logo_copy_2e301ace.png"
              alt="Saving Grace Pentecostal Church Logo"
              className="w-8 h-8 sm:w-9 sm:h-9 object-contain rounded-md"
            />
            <span>SGPC Media</span>
          </a>

          {adminToken ? (
            <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]">
              <a
                href="#overview"
                className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Overview
              </a>
              <a
                href="#upload"
                className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                {editingSermon ? 'Edit Sermon' : 'Upload Sermon'}
              </a>
              <a
                href="#manage"
                className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Manage Archive
              </a>
              <a
                href="#services"
                className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Days of Service
              </a>
              <a
                href="#settings"
                className="hover:text-[#1C1917] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                Security
              </a>
            </nav>
          ) : (
            <span className="hidden md:inline text-xs uppercase tracking-widest text-[#78716C] font-medium whitespace-nowrap">
              Media Team Sign-In
            </span>
          )}

          <div className="flex items-center gap-2 shrink-0">
            {adminToken ? (
              <button
                type="button"
                onClick={() => onAdminTokenChange(null)}
                className="min-h-[40px] sm:min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1917] border border-[#D8D0C3] bg-white rounded-lg hover:bg-[#F3EFE8] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onNavigateHome}
                className="min-h-[40px] sm:min-h-[44px] px-4 py-2 text-xs sm:text-sm font-medium text-[#1C1917] border border-[#D8D0C3] bg-white rounded-lg hover:bg-[#F3EFE8] transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Member View</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E6E0D6]">
          <div>
            <p className="text-xs uppercase tracking-widest text-[#78716C] font-medium">
              Saving Grace Pentecostal Church · Media Team Portal
            </p>
            <h1 className="mt-2 text-3xl sm:text-4xl font-serif font-semibold text-[#1C1917]">
              Sermon Publishing &amp; Archive Desk
            </h1>
          </div>
          <button
            type="button"
            onClick={onNavigateHome}
            className="min-h-[44px] px-4 py-2 rounded-lg border border-[#D8D0C3] bg-white text-sm font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-2 self-start sm:self-auto whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Member App</span>
          </button>
        </div>

        {adminToken && (
          <nav
            aria-label="Admin sections"
            className="md:hidden flex items-center gap-2 overflow-x-auto py-3 border-b border-[#E6E0D6]"
          >
            <a
              href="#overview"
              className="min-h-[40px] px-3 inline-flex items-center rounded-lg border border-[#E6E0D6] bg-white text-xs font-medium text-[#1C1917] whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#upload"
              className="min-h-[40px] px-3 inline-flex items-center rounded-lg border border-[#E6E0D6] bg-white text-xs font-medium text-[#1C1917] whitespace-nowrap shrink-0"
            >
              {editingSermon ? 'Edit Sermon' : 'Upload Sermon'}
            </a>
            <a
              href="#manage"
              className="min-h-[40px] px-3 inline-flex items-center rounded-lg border border-[#E6E0D6] bg-white text-xs font-medium text-[#1C1917] whitespace-nowrap shrink-0"
            >
              Manage Archive
            </a>
            <a
              href="#settings"
              className="min-h-[40px] px-3 inline-flex items-center rounded-lg border border-[#1B4D3E] bg-[#1B4D3E] text-xs font-medium text-[#FBF9F5] whitespace-nowrap shrink-0"
            >
              Security &amp; Passcode
            </a>
          </nav>
        )}

        {!adminToken ? (
          <div className="max-w-md mx-auto my-12 rounded-2xl border border-[#E6E0D6] bg-white p-6 sm:p-8">
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              <div className="flex items-center gap-3 text-[#1B4D3E]">
                <Lock className="w-5 h-5" />
                <h2 className="text-2xl font-serif font-semibold text-[#1C1917]">
                  {adminStatus?.needsClaim ? 'Set Media Team Passcode' : 'Media Team Sign-In'}
                </h2>
              </div>
              <p className="text-sm text-[#57534E] leading-relaxed">
                {adminStatus?.needsClaim
                  ? 'Create a passcode for the Saving Grace Pentecostal Church media team to protect sermon uploads and archive edits.'
                  : 'Enter the media team passcode to upload, edit, feature, or manage church sermons.'}
              </p>

              {authError && (
                <p className="text-sm text-[#9A3412] bg-[#9A3412]/10 px-3 py-2 rounded-lg">
                  {authError}
                </p>
              )}

              <div>
                <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                  {adminStatus?.needsClaim ? 'Choose Passcode (min 4 characters)' : 'Passcode'}
                </label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Enter media team passcode"
                  className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                />
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full min-h-[44px] rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium hover:bg-[#143D31] transition-colors cursor-pointer disabled:opacity-60"
              >
                {authLoading
                  ? 'Verifying...'
                  : adminStatus?.needsClaim
                    ? 'Save Passcode & Continue'
                    : 'Sign In to Admin Desk'}
              </button>

              <p className="text-xs text-[#78716C] pt-1 leading-relaxed">
                Once signed in, you can upload or edit sermons, review analytics, and change the
                team passcode in the Security section.
              </p>
            </form>
          </div>
        ) : (
          <div className="space-y-10 mt-8">
            {/* Overview Metrics */}
            <section id="overview" className="scroll-mt-24 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-2xl border border-[#E6E0D6] bg-white p-5">
                <p className="text-xs uppercase tracking-widest text-[#78716C]">Archive Messages</p>
                <p className="mt-2 text-3xl font-serif font-semibold text-[#1C1917] font-mono tabular-nums">
                  {adminSermons.length}
                </p>
                <p className="mt-1 text-xs text-[#57534E] font-mono tabular-nums">
                  {metrics.publishedCount} live · {metrics.draftCount} drafts
                </p>
              </div>

              <div className="rounded-2xl border border-[#E6E0D6] bg-white p-5">
                <p className="text-xs uppercase tracking-widest text-[#78716C]">Total Streams</p>
                <p className="mt-2 text-3xl font-serif font-semibold text-[#1C1917] font-mono tabular-nums">
                  {metrics.totalStreams}
                </p>
                <p className="mt-1 text-xs text-[#57534E] truncate">
                  {metrics.topSermon ? `Top: ${metrics.topSermon.title}` : 'No streams recorded yet'}
                </p>
              </div>

              <div className="rounded-2xl border border-[#E6E0D6] bg-white p-5">
                <p className="text-xs uppercase tracking-widest text-[#78716C]">
                  Mobile Downloads
                </p>
                <p className="mt-2 text-3xl font-serif font-semibold text-[#1C1917] font-mono tabular-nums">
                  {metrics.totalDownloads}
                </p>
                <p className="mt-1 text-xs text-[#57534E]">Direct saves &amp; offline caches</p>
              </div>

              <div className="rounded-2xl border border-[#E6E0D6] bg-white p-5">
                <p className="text-xs uppercase tracking-widest text-[#78716C]">Media Storage</p>
                <p className="mt-2 text-3xl font-serif font-semibold text-[#1C1917] font-mono tabular-nums">
                  {formatFileSize(metrics.totalBytes)}
                </p>
                <p className="mt-1 text-xs text-[#57534E]">Audio &amp; video files hosted</p>
              </div>
            </section>

            {/* Main Workspace: Upload/Edit + Archive Management */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Upload or Edit Form */}
              <section
                id="upload"
                className="scroll-mt-24 lg:col-span-6 rounded-2xl border border-[#E6E0D6] bg-white p-6"
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-2xl font-serif font-semibold text-[#1C1917]">
                      {editingSermon ? 'Edit Sermon Details' : 'Upload New Sermon'}
                    </h2>
                    <p className="text-sm text-[#57534E] mt-1">
                      {editingSermon
                        ? `Updating "${editingSermon.title}" without replacing its media file.`
                        : 'Publish sermons directly to SGPC Media for streaming and mobile download.'}
                    </p>
                  </div>
                  {editingSermon && (
                    <button
                      type="button"
                      onClick={resetForm}
                      className="min-h-[36px] px-3 rounded-lg border border-[#D8D0C3] text-xs font-medium text-[#44403C] hover:bg-[#F3EFE8] shrink-0 cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                <form onSubmit={handleFormSubmit} className="mt-5 space-y-5">
                  {formError && (
                    <p className="text-sm text-[#9A3412] bg-[#9A3412]/10 px-3 py-2 rounded-lg">
                      {formError}
                    </p>
                  )}
                  {formSuccess && (
                    <p className="text-sm text-[#14532D] bg-[#14532D]/10 px-3 py-2 rounded-lg">
                      {formSuccess}
                    </p>
                  )}

                  {!editingSermon && (
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                        Sermon Audio or Video File (MP3, WAV, M4A, MP4, WebM)
                      </label>
                      <label className="flex flex-col items-center justify-center gap-2 p-5 rounded-xl border border-dashed border-[#C7BEB0] bg-[#FBF9F5] hover:bg-[#F3EFE8] transition-colors cursor-pointer text-center">
                        <Upload className="w-5 h-5 text-[#1B4D3E]" />
                        <span className="text-sm font-medium text-[#1C1917]">
                          {mediaFile ? mediaFile.name : 'Choose sermon audio or video file'}
                        </span>
                        <span className="text-xs text-[#78716C]">
                          {mediaFile
                            ? `${(mediaFile.size / (1024 * 1024)).toFixed(1)} MB${detectedDuration ? ` · ${formatDuration(detectedDuration)}` : ''}`
                            : 'Up to 250 MB · Streamed with seeking & downloadable on mobile'}
                        </span>
                        <input
                          type="file"
                          accept="audio/*,video/*,.mp3,.wav,.m4a,.aac,.ogg,.flac,.mp4,.webm,.mov"
                          className="sr-only"
                          onChange={(e) => handleMediaPick(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                        Sermon Title
                      </label>
                      <input
                        type="text"
                        required
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="e.g. Walking in the Spirit"
                        className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                        Speaker / Pastor
                      </label>
                      <input
                        type="text"
                        required
                        value={speaker}
                        onChange={(e) => setSpeaker(e.target.value)}
                        placeholder="Pastor Nathaniel Brooks"
                        className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                        Series
                      </label>
                      <input
                        type="text"
                        value={series}
                        onChange={(e) => setSeries(e.target.value)}
                        placeholder="Sunday Worship"
                        className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                        Scripture Reference
                      </label>
                      <input
                        type="text"
                        value={scripture}
                        onChange={(e) => setScripture(e.target.value)}
                        placeholder="Galatians 5:16-25"
                        className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                        Date Preached
                      </label>
                      <input
                        type="date"
                        value={datePreached}
                        onChange={(e) => setDatePreached(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm font-mono text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                      Message Summary
                    </label>
                    <textarea
                      rows={3}
                      value={summary}
                      onChange={(e) => setSummary(e.target.value)}
                      placeholder="Brief overview for church members..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-medium text-[#44403C]">Cover Artwork</span>
                      <label className="text-xs font-medium text-[#1B4D3E] hover:underline cursor-pointer">
                        {coverFile ? `Custom: ${coverFile.name}` : 'Or upload custom image'}
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="sr-only"
                          onChange={(e) => setCoverFile(e.target.files?.[0] || null)}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-4 gap-2.5">
                      {PRESET_COVERS.map((item) => {
                        const selected = !coverFile && presetCover === item.url;
                        return (
                          <button
                            key={item.url}
                            type="button"
                            onClick={() => {
                              setCoverFile(null);
                              setPresetCover(item.url);
                            }}
                            className={`rounded-lg overflow-hidden border text-left transition-all cursor-pointer ${
                              selected
                                ? 'border-[#1B4D3E] ring-2 ring-[#1B4D3E]/25'
                                : 'border-[#E6E0D6] opacity-80 hover:opacity-100'
                            }`}
                          >
                            <img
                              src={item.url}
                              alt={item.label}
                              referrerPolicy="no-referrer"
                              className="w-full aspect-4/3 object-cover"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="space-y-2.5 pt-1">
                    <label className="flex items-center gap-2.5 text-sm text-[#1C1917] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={publishNow}
                        onChange={(e) => setPublishNow(e.target.checked)}
                        className="w-4 h-4 accent-[#1B4D3E]"
                      />
                      <span>Published and visible to church members</span>
                    </label>
                    <label className="flex items-center gap-2.5 text-sm text-[#1C1917] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={pinFeatured}
                        onChange={(e) => setPinFeatured(e.target.checked)}
                        className="w-4 h-4 accent-[#1B4D3E]"
                      />
                      <span>Feature as main Sunday message at top of SGPC Media</span>
                    </label>
                  </div>

                  {uploadProgress !== null && (
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-xs font-mono tabular-nums text-[#44403C]">
                        <span>Uploading sermon to SGPC Media...</span>
                        <span>{uploadProgress}%</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-[#EFEAE0] overflow-hidden">
                        <div
                          className="h-full bg-[#1B4D3E] transition-[width] duration-150"
                          style={{width: `${uploadProgress}%`}}
                        />
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex justify-end gap-3">
                    {editingSermon && (
                      <button
                        type="button"
                        onClick={resetForm}
                        className="min-h-[44px] px-4 py-2 rounded-lg border border-[#D8D0C3] text-sm font-medium text-[#44403C] hover:bg-[#F3EFE8] cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={uploadProgress !== null || savingEdit}
                      className="min-h-[44px] px-6 py-2.5 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium hover:bg-[#143D31] transition-colors cursor-pointer disabled:opacity-60"
                    >
                      {editingSermon
                        ? savingEdit
                          ? 'Saving...'
                          : 'Save Changes'
                        : publishNow
                          ? 'Publish Sermon'
                          : 'Save as Draft'}
                    </button>
                  </div>
                </form>
              </section>

              {/* Archive Management */}
              <section
                id="manage"
                className="scroll-mt-24 lg:col-span-6 rounded-2xl border border-[#E6E0D6] bg-white overflow-hidden"
              >
                <div className="px-6 py-5 border-b border-[#E6E0D6] space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-2xl font-serif font-semibold text-[#1C1917]">
                        Manage Archive
                      </h2>
                      <p className="text-xs font-mono tabular-nums text-[#78716C] mt-0.5">
                        {filteredAdminSermons.length} of {adminSermons.length} sermons shown
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      disabled={adminSermons.length === 0}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg border border-[#D8D0C3] text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Export CSV</span>
                    </button>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={adminSearch}
                        onChange={(e) => setAdminSearch(e.target.value)}
                        placeholder="Filter archive..."
                        aria-label="Filter admin archive"
                        className="w-full min-h-[40px] pl-9 pr-3 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-xs text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                      />
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-[#EFEAE0] rounded-lg shrink-0">
                      {(
                        [
                          {id: 'all', label: 'All'},
                          {id: 'published', label: 'Live'},
                          {id: 'drafts', label: 'Drafts'},
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setAdminFilter(tab.id)}
                          className={`min-h-[32px] px-2.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                            adminFilter === tab.id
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

                {/* Inline Admin Preview Player */}
                {previewSermon && (
                  <div className="px-6 py-4 bg-[#F3EFE8] border-b border-[#E6E0D6] space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs uppercase tracking-widest text-[#78716C]">
                          Admin Media Preview
                        </p>
                        <p className="text-sm font-semibold text-[#1C1917] truncate">
                          {previewSermon.title}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setPreviewSermon(null)}
                        className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                      >
                        Close
                      </button>
                    </div>
                    {previewSermon.mediaType === 'video' ? (
                      <video
                        key={previewSermon.id}
                        src={getStreamUrl(previewSermon)}
                        controls
                        className="w-full rounded-lg bg-black max-h-56"
                      />
                    ) : (
                      <audio
                        key={previewSermon.id}
                        src={getStreamUrl(previewSermon)}
                        controls
                        autoPlay
                        className="w-full h-10"
                      />
                    )}
                  </div>
                )}

                {loadingSermons ? (
                  <div className="p-6 text-sm text-[#57534E]">Loading sermon archive...</div>
                ) : filteredAdminSermons.length === 0 ? (
                  <div className="p-6 text-sm text-[#57534E]">
                    No sermons match your current filter.
                  </div>
                ) : (
                  <div className="divide-y divide-[#E6E0D6]">
                    {filteredAdminSermons.map((sermon) => {
                      const isDraft = sermon.published === false;
                      const isFeatured = Boolean(sermon.featured);
                      const isPreviewing = previewSermon?.id === sermon.id;
                      const busy = actionBusyId === sermon.id;

                      return (
                        <div key={sermon.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <img
                                src={sermon.coverUrl}
                                alt={sermon.title}
                                referrerPolicy="no-referrer"
                                className="w-12 h-12 rounded-lg object-cover border border-[#E6E0D6] shrink-0"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-[#1C1917] truncate">
                                  {sermon.title}
                                </p>
                                <p className="text-xs text-[#57534E] truncate">
                                  {sermon.speaker} · {formatDateReadable(sermon.datePreached)} ·{' '}
                                  {isDraft ? 'Draft (Hidden)' : 'Live'}
                                  {isFeatured ? ' · Featured Hero' : ''}
                                </p>
                                <p className="text-xs font-mono tabular-nums text-[#78716C] mt-1 flex items-center gap-2">
                                  {sermon.mediaType === 'video' ? (
                                    <Video className="w-3.5 h-3.5" />
                                  ) : (
                                    <Headphones className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {formatFileSize(sermon.fileSizeBytes)} · {sermon.streams}{' '}
                                    streams · {sermon.downloads} downloads
                                  </span>
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewSermon(isPreviewing ? null : sermon)
                                }
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#E6E0D6] text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                {isPreviewing ? (
                                  <>
                                    <Pause className="w-3.5 h-3.5" />
                                    <span>Stop</span>
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-3.5 h-3.5" />
                                    <span>Preview</span>
                                  </>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() => startEditing(sermon)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#E6E0D6] text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleToggleFeatured(sermon)}
                                className={`min-h-[36px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 ${
                                  isFeatured
                                    ? 'border-[#8C5A2B] bg-[#8C5A2B]/10 text-[#78350F]'
                                    : 'border-[#E6E0D6] text-[#44403C] hover:bg-[#F3EFE8]'
                                }`}
                              >
                                <Star className="w-3.5 h-3.5" />
                                <span>{isFeatured ? 'Featured' : 'Feature'}</span>
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleTogglePublished(sermon)}
                                className="min-h-[36px] px-2.5 rounded-lg border border-[#E6E0D6] text-xs font-medium text-[#44403C] hover:bg-[#F3EFE8] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                              >
                                {isDraft ? (
                                  <>
                                    <Eye className="w-3.5 h-3.5" />
                                    <span>Publish</span>
                                  </>
                                ) : (
                                  <>
                                    <EyeOff className="w-3.5 h-3.5" />
                                    <span>Hide</span>
                                  </>
                                )}
                              </button>
                            </div>

                            {confirmDeleteId === sermon.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={deletingId === sermon.id}
                                  onClick={() => handleConfirmDelete(sermon)}
                                  className="min-h-[36px] px-2.5 rounded-md bg-[#9A3412] text-white text-xs font-medium cursor-pointer disabled:opacity-60"
                                >
                                  {deletingId === sermon.id ? 'Removing...' : 'Confirm'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="min-h-[36px] px-2.5 rounded-md border border-[#D8D0C3] text-xs font-medium text-[#44403C] cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(sermon.id)}
                                aria-label={`Remove ${sermon.title}`}
                                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#78716C] hover:text-[#9A3412] hover:bg-[#9A3412]/10 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Days of Service Schedule Management */}
            <section
              id="services"
              className="scroll-mt-24 rounded-2xl border border-[#E6E0D6] bg-white p-6 max-w-4xl"
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2.5">
                  <Calendar className="w-5 h-5 text-[#1B4D3E]" />
                  <div>
                    <h2 className="text-2xl font-serif font-semibold text-[#1C1917]">
                      Days of Service Schedule
                    </h2>
                    <p className="text-xs text-[#57534E] mt-0.5">
                      Configure weekly gatherings, midweek services, prayer vigils, and notices displayed on the home page.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddServiceItem}
                  className="min-h-[40px] px-3.5 py-2 rounded-lg bg-[#1B4D3E]/10 text-[#1B4D3E] text-xs font-medium hover:bg-[#1B4D3E]/20 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add Service</span>
                </button>
              </div>

              <form onSubmit={handleSaveServices} className="mt-6 space-y-6">
                {servicesMsg && (
                  <p
                    className={`text-sm px-3.5 py-2.5 rounded-lg ${
                      servicesMsg.type === 'ok'
                        ? 'text-[#14532D] bg-[#14532D]/10'
                        : 'text-[#9A3412] bg-[#9A3412]/10'
                    }`}
                  >
                    {servicesMsg.text}
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                      Section Headline
                    </label>
                    <input
                      type="text"
                      required
                      value={servicesConfig.headline}
                      onChange={(e) =>
                        setServicesConfig((prev) => ({...prev, headline: e.target.value}))
                      }
                      placeholder="e.g. Days of Service"
                      className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1.5">
                      Notice / Subtitle
                    </label>
                    <input
                      type="text"
                      value={servicesConfig.notice || ''}
                      onChange={(e) =>
                        setServicesConfig((prev) => ({...prev, notice: e.target.value}))
                      }
                      placeholder="e.g. Join us in person or online throughout the week"
                      className="w-full min-h-[44px] px-3.5 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                    />
                  </div>
                </div>

                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-[#1C1917] border-b border-[#E6E0D6] pb-2">
                    Service Schedule Items ({servicesConfig.services.length})
                  </h3>

                  {servicesConfig.services.length === 0 ? (
                    <p className="text-sm text-[#78716C] italic py-2">
                      No services configured. Click "Add Service" to add a worship or midweek service.
                    </p>
                  ) : (
                    <div className="space-y-4">
                      {servicesConfig.services.map((service, index) => (
                        <div
                          key={service.id}
                          className="p-4 rounded-xl border border-[#E6E0D6] bg-[#FBF9F5] space-y-3 relative group"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="text-xs font-mono font-medium text-[#78716C]">
                              Service #{index + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleRemoveServiceItem(service.id)}
                              className="text-[#78716C] hover:text-[#9A3412] p-1 rounded-md hover:bg-[#9A3412]/10 transition-colors cursor-pointer"
                              title="Remove service"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label className="block text-xs font-medium text-[#44403C] mb-1">
                                Service Name
                              </label>
                              <input
                                type="text"
                                required
                                value={service.name}
                                onChange={(e) =>
                                  handleUpdateServiceItem(service.id, 'name', e.target.value)
                                }
                                placeholder="e.g. Sunday Celebration Worship"
                                className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#D8D0C3] text-xs text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#44403C] mb-1">
                                Day(s)
                              </label>
                              <input
                                type="text"
                                required
                                value={service.day}
                                onChange={(e) =>
                                  handleUpdateServiceItem(service.id, 'day', e.target.value)
                                }
                                placeholder="e.g. Sundays or Wednesdays"
                                className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#D8D0C3] text-xs text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-medium text-[#44403C] mb-1">
                                Time(s)
                              </label>
                              <input
                                type="text"
                                required
                                value={service.time}
                                onChange={(e) =>
                                  handleUpdateServiceItem(service.id, 'time', e.target.value)
                                }
                                placeholder="e.g. 9:00 AM & 11:00 AM"
                                className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#D8D0C3] text-xs text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
                            <div className="sm:col-span-2">
                              <label className="block text-xs font-medium text-[#44403C] mb-1">
                                Description / Focus
                              </label>
                              <input
                                type="text"
                                value={service.description || ''}
                                onChange={(e) =>
                                  handleUpdateServiceItem(service.id, 'description', e.target.value)
                                }
                                placeholder="e.g. Congregational worship and teaching"
                                className="w-full min-h-[40px] px-3 rounded-lg bg-white border border-[#D8D0C3] text-xs text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                              />
                            </div>
                            <div className="pt-2 sm:pt-6">
                              <label className="flex items-center gap-2 text-xs font-medium text-[#1C1917] cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(service.isMidweek)}
                                  onChange={(e) =>
                                    handleUpdateServiceItem(service.id, 'isMidweek', e.target.checked)
                                  }
                                  className="w-4 h-4 accent-[#1B4D3E]"
                                />
                                <span>Midweek / Special Service Badge</span>
                              </label>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="submit"
                    disabled={savingServices}
                    className="min-h-[44px] px-6 py-2.5 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium hover:bg-[#143D31] transition-colors cursor-pointer disabled:opacity-60"
                  >
                    {savingServices ? 'Saving Schedule...' : 'Save Days of Service Schedule'}
                  </button>
                </div>
              </form>
            </section>

            {/* Security & Passcode Settings */}
            <section
              id="settings"
              className="scroll-mt-24 rounded-2xl border border-[#E6E0D6] bg-white p-6 max-w-4xl"
            >
              <div className="flex items-center gap-2.5">
                <KeyRound className="w-5 h-5 text-[#1B4D3E]" />
                <h2 className="text-2xl font-serif font-semibold text-[#1C1917]">
                  Media Team Security
                </h2>
              </div>

              <form onSubmit={handlePasscodeChange} className="mt-4 space-y-4">
                <p className="text-sm text-[#57534E] leading-relaxed">
                  {adminStatus?.envConfigured && !adminStatus?.hasCustomPasscode
                    ? 'Currently using the initial environment passcode. Enter it as your current passcode below to set a custom Media Team passcode.'
                    : 'Update the Media Team passcode used to access this admin portal.'}
                </p>
                {passcodeMessage && (
                  <p
                    className={`text-sm px-3 py-2 rounded-lg ${
                      passcodeMessage.type === 'ok'
                        ? 'text-[#14532D] bg-[#14532D]/10'
                        : 'text-[#9A3412] bg-[#9A3412]/10'
                    }`}
                  >
                    {passcodeMessage.text}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Current Passcode
                    </label>
                    <input
                      type="password"
                      required
                      value={currentPasscode}
                      onChange={(e) => setCurrentPasscode(e.target.value)}
                      placeholder="Current passcode"
                      className="w-full min-h-[44px] px-3 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm focus:outline-none focus:border-[#1B4D3E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      New Passcode
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={newPasscode}
                      onChange={(e) => setNewPasscode(e.target.value)}
                      placeholder="Min 4 characters"
                      className="w-full min-h-[44px] px-3 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm focus:outline-none focus:border-[#1B4D3E]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#44403C] mb-1">
                      Confirm New
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={confirmNewPasscode}
                      onChange={(e) => setConfirmNewPasscode(e.target.value)}
                      placeholder="Repeat new passcode"
                      className="w-full min-h-[44px] px-3 rounded-lg bg-[#FBF9F5] border border-[#D8D0C3] text-sm focus:outline-none focus:border-[#1B4D3E]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={changingPasscode}
                  className="min-h-[44px] px-5 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium hover:bg-[#143D31] transition-colors cursor-pointer disabled:opacity-60"
                >
                  {changingPasscode ? 'Updating...' : 'Update Passcode'}
                </button>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
};
