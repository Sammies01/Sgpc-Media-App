import React, {useState} from 'react';
import {Check, ListMusic, Plus, X} from 'lucide-react';
import type {Playlist, Sermon} from '../types';

interface AddToPlaylistModalProps {
  sermon: Sermon | null;
  playlists: Playlist[];
  onClose: () => void;
  onToggleSermon: (playlist: Playlist, sermon: Sermon) => void;
  onCreateAndAdd: (name: string, sermon: Sermon) => void;
}

export const AddToPlaylistModal: React.FC<AddToPlaylistModalProps> = ({
  sermon,
  playlists,
  onClose,
  onToggleSermon,
  onCreateAndAdd,
}) => {
  const [newName, setNewName] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);

  if (!sermon) {
    return null;
  }

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setNameError('Enter a name for your new playlist.');
      return;
    }
    setNameError(null);
    onCreateAndAdd(trimmed, sermon);
    setNewName('');
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-picker-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[88vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#FBF9F5] border border-[#E6E0D6] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile bottom-sheet grab handle */}
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-[#D8D0C3]" aria-hidden="true" />
        </div>

        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#E6E0D6]">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest text-[#78716C] font-medium">
              Personal Playlists
            </p>
            <h2
              id="playlist-picker-title"
              className="text-xl font-serif font-semibold text-[#1C1917]"
            >
              Add to Playlist
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close playlist picker"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Selected Sermon Context */}
        <div className="px-5 py-3.5 bg-[#F3EFE8]/70 border-b border-[#E6E0D6] flex items-center gap-3">
          <img
            src={sermon.coverUrl}
            alt={sermon.title}
            referrerPolicy="no-referrer"
            className="w-11 h-11 rounded-lg object-cover border border-[#E6E0D6] shrink-0"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#1C1917] truncate">{sermon.title}</p>
            <p className="text-xs text-[#57534E] truncate">
              {sermon.speaker} · {sermon.scripture}
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Existing Playlists */}
          <div>
            <p className="text-xs font-medium text-[#44403C] mb-2">
              {playlists.length > 0 ? 'Choose a playlist' : 'No playlists created yet'}
            </p>
            {playlists.length > 0 ? (
              <div className="divide-y divide-[#E6E0D6] rounded-xl border border-[#E6E0D6] bg-white overflow-hidden">
                {playlists.map((playlist) => {
                  const included = playlist.sermonIds.includes(sermon.id);
                  return (
                    <button
                      key={playlist.id}
                      type="button"
                      onClick={() => onToggleSermon(playlist, sermon)}
                      className="w-full min-h-[54px] px-4 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[#FBF9F5] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                            included
                              ? 'bg-[#1B4D3E] text-[#FBF9F5]'
                              : 'bg-[#F3EFE8] text-[#57534E]'
                          }`}
                        >
                          {included ? (
                            <Check className="w-4 h-4" />
                          ) : (
                            <ListMusic className="w-4 h-4" />
                          )}
                        </span>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-[#1C1917] truncate">
                            {playlist.name}
                          </p>
                          <p className="text-xs font-mono tabular-nums text-[#78716C]">
                            {playlist.sermonIds.length}{' '}
                            {playlist.sermonIds.length === 1 ? 'sermon' : 'sermons'}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-xs font-medium whitespace-nowrap shrink-0 ${
                          included ? 'text-[#14532D]' : 'text-[#1B4D3E]'
                        }`}
                      >
                        {included ? 'Added' : 'Add'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-[#E6E0D6] bg-white px-4 py-3 text-xs text-[#57534E] leading-relaxed">
                Create your first playlist below to save this message for easy listening anytime.
              </div>
            )}
          </div>

          {/* Create New Playlist Form */}
          <form onSubmit={handleCreateSubmit} className="space-y-2.5 pt-2 border-t border-[#E6E0D6]">
            <label
              htmlFor="new-playlist-name-modal"
              className="block text-xs font-medium text-[#44403C]"
            >
              Create New Playlist
            </label>
            {nameError && (
              <p className="text-xs text-[#9A3412] bg-[#9A3412]/10 px-3 py-1.5 rounded-lg">
                {nameError}
              </p>
            )}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                id="new-playlist-name-modal"
                type="text"
                maxLength={80}
                value={newName}
                onChange={(e) => {
                  setNewName(e.target.value);
                  if (nameError) setNameError(null);
                }}
                placeholder="e.g. Morning Devotions"
                className="flex-1 min-h-[44px] px-3.5 rounded-lg bg-white border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
              />
              <button
                type="submit"
                className="min-h-[44px] px-4 py-2 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#143D31] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Create &amp; Add</span>
              </button>
            </div>
          </form>
        </div>

        <div className="px-5 py-3 border-t border-[#E6E0D6] bg-white flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-5 py-2 rounded-lg border border-[#D8D0C3] text-sm font-medium text-[#1C1917] hover:bg-[#F3EFE8] transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
