import {useCallback, useEffect, useState} from 'react';
import {getStreamUrl, type Sermon} from '../types';

const OFFLINE_CACHE_NAME = 'grace-sanctuary-offline-v1';
const OFFLINE_META_KEY = 'grace_sanctuary_offline_sermons_v1';

export interface OfflineSavedEntry {
  sermon: Sermon;
  savedAt: string;
}

export function useOfflineLibrary() {
  const [savedEntries, setSavedEntries] = useState<OfflineSavedEntry[]>([]);
  const [savingIds, setSavingIds] = useState<Record<string, number>>({});
  const [offlineError, setOfflineError] = useState<string | null>(null);

  const loadMetadata = useCallback((): OfflineSavedEntry[] => {
    try {
      const raw = localStorage.getItem(OFFLINE_META_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }, []);

  useEffect(() => {
    setSavedEntries(loadMetadata());
  }, [loadMetadata]);

  const persistMetadata = useCallback((entries: OfflineSavedEntry[]) => {
    setSavedEntries(entries);
    try {
      localStorage.setItem(OFFLINE_META_KEY, JSON.stringify(entries));
    } catch {
      // Ignore storage quota issues for metadata
    }
  }, []);

  const isSavedOffline = useCallback(
    (sermonId: string) => savedEntries.some((entry) => entry.sermon.id === sermonId),
    [savedEntries],
  );

  const saveForOffline = useCallback(
    async (sermon: Sermon): Promise<boolean> => {
      setOfflineError(null);
      if (!('caches' in window)) {
        setOfflineError('Offline caching is not supported in this browser. Use Download File instead.');
        return false;
      }

      const streamUrl = getStreamUrl(sermon);
      setSavingIds((prev) => ({...prev, [sermon.id]: 1}));

      try {
        const response = await fetch(streamUrl);
        if (!response.ok) {
          throw new Error('Could not fetch sermon media for offline storage.');
        }

        const contentLength = Number(response.headers.get('content-length')) || sermon.fileSizeBytes || 0;
        const reader = response.body?.getReader();
        const chunks: Uint8Array[] = [];
        let received = 0;

        if (reader) {
          while (true) {
            const {done, value} = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.length;
              if (contentLength > 0) {
                const pct = Math.min(99, Math.max(5, Math.round((received / contentLength) * 100)));
                setSavingIds((prev) => ({...prev, [sermon.id]: pct}));
              }
            }
          }
        }

        const blob =
          chunks.length > 0
            ? new Blob(chunks as BlobPart[], {type: sermon.mimeType})
            : await response.blob();
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        await cache.put(
          streamUrl,
          new Response(blob, {
            status: 200,
            headers: {
              'Content-Type': sermon.mimeType,
              'Content-Length': String(blob.size),
            },
          }),
        );

        const nextEntries = [
          {sermon, savedAt: new Date().toISOString()},
          ...loadMetadata().filter((entry) => entry.sermon.id !== sermon.id),
        ];
        persistMetadata(nextEntries);
        return true;
      } catch (err) {
        setOfflineError(err instanceof Error ? err.message : 'Unable to save sermon offline.');
        return false;
      } finally {
        setSavingIds((prev) => {
          const copy = {...prev};
          delete copy[sermon.id];
          return copy;
        });
      }
    },
    [loadMetadata, persistMetadata],
  );

  const removeFromOffline = useCallback(
    async (sermon: Sermon) => {
      try {
        if ('caches' in window) {
          const cache = await caches.open(OFFLINE_CACHE_NAME);
          await cache.delete(getStreamUrl(sermon));
        }
      } finally {
        const nextEntries = loadMetadata().filter((entry) => entry.sermon.id !== sermon.id);
        persistMetadata(nextEntries);
      }
    },
    [loadMetadata, persistMetadata],
  );

  const resolvePlayableUrl = useCallback(async (sermon: Sermon): Promise<{url: string; fromCache: boolean}> => {
    const streamUrl = getStreamUrl(sermon);
    if ('caches' in window) {
      try {
        const cache = await caches.open(OFFLINE_CACHE_NAME);
        const cachedResponse = await cache.match(streamUrl);
        if (cachedResponse) {
          const blob = await cachedResponse.blob();
          return {url: URL.createObjectURL(blob), fromCache: true};
        }
      } catch {
        // Fallback to network stream
      }
    }
    return {url: streamUrl, fromCache: false};
  }, []);

  const totalOfflineBytes = savedEntries.reduce(
    (sum, entry) => sum + (entry.sermon.fileSizeBytes || 0),
    0,
  );

  return {
    savedEntries,
    savingIds,
    offlineError,
    clearOfflineError: () => setOfflineError(null),
    isSavedOffline,
    saveForOffline,
    removeFromOffline,
    resolvePlayableUrl,
    totalOfflineBytes,
  };
}
