import {useCallback, useEffect, useState} from 'react';
import type {Playlist} from '../types';

const PLAYLISTS_STORAGE_KEY = 'sgpc_media_playlists_v1';

function readStoredPlaylists(): Playlist[] {
  try {
    const raw = localStorage.getItem(PLAYLISTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Playlist =>
        item &&
        typeof item.id === 'string' &&
        typeof item.name === 'string' &&
        Array.isArray(item.sermonIds),
    );
  } catch {
    return [];
  }
}

export function usePlaylists() {
  const [playlists, setPlaylists] = useState<Playlist[]>(() =>
    typeof window !== 'undefined' ? readStoredPlaylists() : [],
  );

  useEffect(() => {
    try {
      localStorage.setItem(PLAYLISTS_STORAGE_KEY, JSON.stringify(playlists));
    } catch {
      // Ignore storage quota errors
    }
  }, [playlists]);

  const createPlaylist = useCallback((rawName: string, initialSermonId?: string): Playlist | null => {
    const name = rawName.trim().slice(0, 80);
    if (!name) return null;
    const now = new Date().toISOString();
    const created: Playlist = {
      id: `pl-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      name,
      sermonIds: initialSermonId ? [initialSermonId] : [],
      createdAt: now,
      updatedAt: now,
    };
    setPlaylists((prev) => [created, ...prev]);
    return created;
  }, []);

  const renamePlaylist = useCallback((playlistId: string, rawName: string) => {
    const name = rawName.trim().slice(0, 80);
    if (!name) return;
    const now = new Date().toISOString();
    setPlaylists((prev) =>
      prev.map((pl) => (pl.id === playlistId ? {...pl, name, updatedAt: now} : pl)),
    );
  }, []);

  const deletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
  }, []);

  const addSermonToPlaylist = useCallback((playlistId: string, sermonId: string) => {
    const now = new Date().toISOString();
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId || pl.sermonIds.includes(sermonId)) return pl;
        return {...pl, sermonIds: [...pl.sermonIds, sermonId], updatedAt: now};
      }),
    );
  }, []);

  const removeSermonFromPlaylist = useCallback((playlistId: string, sermonId: string) => {
    const now = new Date().toISOString();
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        return {
          ...pl,
          sermonIds: pl.sermonIds.filter((id) => id !== sermonId),
          updatedAt: now,
        };
      }),
    );
  }, []);

  const toggleSermonInPlaylist = useCallback((playlistId: string, sermonId: string): boolean => {
    let added = false;
    const now = new Date().toISOString();
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        const exists = pl.sermonIds.includes(sermonId);
        added = !exists;
        return {
          ...pl,
          sermonIds: exists
            ? pl.sermonIds.filter((id) => id !== sermonId)
            : [...pl.sermonIds, sermonId],
          updatedAt: now,
        };
      }),
    );
    return added;
  }, []);

  const isSermonInAnyPlaylist = useCallback(
    (sermonId: string) => playlists.some((pl) => pl.sermonIds.includes(sermonId)),
    [playlists],
  );

  return {
    playlists,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addSermonToPlaylist,
    removeSermonFromPlaylist,
    toggleSermonInPlaylist,
    isSermonInAnyPlaylist,
  };
}
