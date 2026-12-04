import React, {useEffect} from 'react';
import {
  BookOpen,
  Calendar,
  Download,
  HardDriveDownload,
  Headphones,
  ListMusic,
  ListPlus,
  LogIn,
  LogOut,
  Menu,
  Shield,
  Share2,
  X,
} from 'lucide-react';
import type {User} from 'firebase/auth';

interface NavigationDrawerProps {
  open: boolean;
  user: User | null;
  authReady: boolean;
  savedCount: number;
  onClose: () => void;
  onOpenSignIn: () => void;
  onSignOut: () => void;
  onNavigateAdmin: () => void;
  onShareApp: () => void;
  onOpenDaysOfService?: () => void;
}

export const NavigationDrawer: React.FC<NavigationDrawerProps> = ({
  open,
  user,
  authReady,
  savedCount,
  onClose,
  onOpenSignIn,
  onSignOut,
  onNavigateAdmin,
  onShareApp,
  onOpenDaysOfService,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) {
    return null;
  }

  const firstName = user?.displayName?.trim().split(/\s+/)[0] || user?.email?.split('@')[0] || 'Member';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Navigation Menu"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xs sm:max-w-sm h-full bg-[#FBF9F5] border-l border-[#E6E0D6] shadow-2xl flex flex-col overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-[#E6E0D6] bg-white/50">
          <div className="flex items-center gap-3">
            <img
              src="/assets/aistudio/church_logo_copy_2e301ace.png"
              alt="SGPC Logo"
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover border border-[#D8D0C3] shadow-xs shrink-0"
            />
            <div>
              <p className="text-[11px] uppercase tracking-widest text-[#78716C] font-medium">
                Saving Grace Pentecostal Church
              </p>
              <h2 className="text-lg font-serif font-semibold text-[#1C1917] mt-0.5">
                SGPC Media
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFEAE0] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* User Account Card */}
        <div className="p-6 border-b border-[#E6E0D6] bg-[#EFEAE0]/40">
          {user ? (
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                {user.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt={user.displayName || 'Member'}
                    referrerPolicy="no-referrer"
                    className="w-11 h-11 rounded-full object-cover border border-[#D8D0C3] shrink-0"
                  />
                ) : (
                  <span className="w-11 h-11 rounded-full bg-[#1B4D3E] text-[#FBF9F5] text-sm font-semibold flex items-center justify-center shrink-0">
                    {(user.displayName || user.email || 'M').trim().charAt(0).toUpperCase()}
                  </span>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-serif font-semibold text-[#1C1917] truncate">
                    {user.displayName || 'SGPC Member'}
                  </p>
                  <p className="text-xs text-[#78716C] truncate mt-0.5">{user.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  onClose();
                }}
                className="w-full min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-[#D8D0C3] text-xs font-medium text-[#9A3412] hover:bg-[#9A3412]/10 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Sign Out Account</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3 text-center">
              <p className="text-xs text-[#57534E]">
                Sign in to sync your personal playlists, save sermons offline, and listen without limits.
              </p>
              <button
                type="button"
                disabled={!authReady}
                onClick={() => {
                  onClose();
                  onOpenSignIn();
                }}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium inline-flex items-center justify-center gap-2 hover:bg-[#143D31] transition-colors cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In or Register</span>
              </button>
            </div>
          )}
        </div>

        {/* Navigation Link Groups */}
        <div className="p-6 space-y-6 flex-1">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-[#78716C] font-semibold mb-2">
              Browse &amp; Listen
            </p>
            <nav className="space-y-1">
              <a
                href="#sermons"
                onClick={onClose}
                className="min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-[#1C1917] hover:bg-[#EFEAE0] flex items-center gap-3 transition-colors"
              >
                <Headphones className="w-4 h-4 text-[#1B4D3E]" />
                <span>Sermon Archive</span>
              </a>
              <a
                href="#series"
                onClick={onClose}
                className="min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-[#1C1917] hover:bg-[#EFEAE0] flex items-center gap-3 transition-colors"
              >
                <BookOpen className="w-4 h-4 text-[#1B4D3E]" />
                <span>Teaching Series</span>
              </a>
              <a
                href="#playlists"
                onClick={onClose}
                className="min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-[#1C1917] hover:bg-[#EFEAE0] flex items-center gap-3 transition-colors"
              >
                <ListMusic className="w-4 h-4 text-[#1B4D3E]" />
                <span>Personal Playlists</span>
              </a>
              <a
                href="#offline"
                onClick={onClose}
                className="min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-[#1C1917] hover:bg-[#EFEAE0] flex items-center justify-between transition-colors"
              >
                <div className="flex items-center gap-3">
                  <HardDriveDownload className="w-4 h-4 text-[#1B4D3E]" />
                  <span>Offline Library</span>
                </div>
                {savedCount > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-[#1B4D3E]/10 text-[#1B4D3E] text-xs font-mono font-semibold">
                    {savedCount}
                  </span>
                )}
              </a>
            </nav>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-widest text-[#78716C] font-semibold mb-2">
              Church Information
            </p>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenDaysOfService?.();
                }}
                className="w-full text-left min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-[#1C1917] hover:bg-[#EFEAE0] flex items-center gap-3 transition-colors cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-[#1B4D3E]" />
                <span>Days of Service &amp; Schedule</span>
              </button>
            </nav>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-widest text-[#78716C] font-semibold mb-2">
              App Actions
            </p>
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onShareApp();
                }}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-[#1C1917] hover:bg-[#EFEAE0] flex items-center gap-3 transition-colors text-left cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[#1B4D3E]" />
                <span>Share SGPC Media</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateAdmin();
                }}
                className="w-full min-h-[44px] px-3 py-2.5 rounded-lg text-sm font-medium text-[#1C1917] hover:bg-[#EFEAE0] flex items-center gap-3 transition-colors text-left cursor-pointer"
              >
                <Shield className="w-4 h-4 text-[#1B4D3E]" />
                <span>Media Team Admin</span>
              </button>
            </nav>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="px-6 py-4 border-t border-[#E6E0D6] bg-white/55 text-center text-xs text-[#78716C]">
          Saving Grace Pentecostal Church · SGPC Media
        </div>
      </div>
    </div>
  );
};
