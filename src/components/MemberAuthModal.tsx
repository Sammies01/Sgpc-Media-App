import React, {useCallback, useEffect, useRef, useState} from 'react';
import {ExternalLink, Lock, Mail, User as UserIcon, X} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  formatAuthErrorMessage,
  getAuthErrorCode,
  isRunningInIframe,
  useMemberAuth,
} from '../hooks/useMemberAuth';

export type AuthModalReason = 'preview_limit' | 'download_gate' | 'manual_signin' | null;
type AuthMode = 'register' | 'signin' | 'reset';

interface GoogleAccountsId {
  initialize: (config: {
    client_id: string;
    callback: (response: {credential?: string}) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
    itp_support?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: 'outline' | 'filled_blue' | 'filled_black';
      size?: 'large' | 'medium' | 'small';
      text?: 'signin_with' | 'signup_with' | 'continue_with' | 'signin';
      shape?: 'rectangular' | 'pill' | 'circle' | 'square';
      logo_alignment?: 'left' | 'center';
      width?: number;
    },
  ) => void;
}

function getGoogleAccountsId(): GoogleAccountsId | undefined {
  if (typeof window === 'undefined') return undefined;
  return (window as unknown as {google?: {accounts?: {id?: GoogleAccountsId}}}).google?.accounts
    ?.id;
}

interface MemberAuthModalProps {
  open: boolean;
  reason: AuthModalReason;
  sermonTitle?: string | null;
  onClose: () => void;
  onAuthenticated: () => void;
}

export const MemberAuthModal: React.FC<MemberAuthModalProps> = ({
  open,
  reason,
  sermonTitle,
  onClose,
  onAuthenticated,
}) => {
  const {
    signInWithGoogle,
    signInWithGoogleIdToken,
    signInWithGoogleRedirect,
    registerWithEmail,
    signInWithEmail,
    sendPasswordReset,
    redirectError,
    clearRedirectError,
  } = useMemberAuth();

  const [mode, setMode] = useState<AuthMode>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busyProvider, setBusyProvider] = useState<'google' | 'email' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [showBrowserTabHelp, setShowBrowserTabHelp] = useState(false);
  const [gisRendered, setGisRendered] = useState(false);

  const gisButtonRef = useRef<HTMLDivElement | null>(null);
  const onAuthenticatedRef = useRef(onAuthenticated);
  onAuthenticatedRef.current = onAuthenticated;

  const signInWithGoogleIdTokenRef = useRef(signInWithGoogleIdToken);
  signInWithGoogleIdTokenRef.current = signInWithGoogleIdToken;

  const inIframe = isRunningInIframe();

  const handleGisCredential = useCallback(async (response: {credential?: string}) => {
    if (!response?.credential) {
      setErrorMsg('Google sign-in did not return a credential. Please try again.');
      return;
    }
    setErrorMsg(null);
    setInfoMsg(null);
    setShowBrowserTabHelp(false);
    setBusyProvider('google');
    try {
      await signInWithGoogleIdTokenRef.current(response.credential);
      onAuthenticatedRef.current();
    } catch (err) {
      setErrorMsg(formatAuthErrorMessage(err));
      if (isRunningInIframe()) {
        setShowBrowserTabHelp(true);
      }
    } finally {
      setBusyProvider(null);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setErrorMsg(redirectError || null);
      setInfoMsg(null);
      setShowBrowserTabHelp(false);
      setBusyProvider(null);
      if (reason === 'manual_signin') {
        setMode('signin');
      } else {
        setMode('register');
      }
    } else {
      setGisRendered(false);
    }
  }, [open, reason, redirectError]);

  useEffect(() => {
    if (!open || !firebaseConfig.oAuthClientId) return;

    let cancelled = false;
    let attempts = 0;

    const tryRenderGisButton = () => {
      if (cancelled) return;
      const gsi = getGoogleAccountsId();
      const container = gisButtonRef.current;
      if (gsi && container) {
        try {
          gsi.initialize({
            client_id: firebaseConfig.oAuthClientId,
            callback: (res) => void handleGisCredential(res),
            auto_select: false,
            cancel_on_tap_outside: false,
            itp_support: true,
          });
          container.innerHTML = '';
          const measuredWidth = Math.min(390, Math.max(240, container.clientWidth || 320));
          gsi.renderButton(container, {
            theme: 'outline',
            size: 'large',
            text: 'continue_with',
            shape: 'rectangular',
            logo_alignment: 'left',
            width: measuredWidth,
          });
          setGisRendered(true);
        } catch {
          setGisRendered(false);
        }
        return;
      }

      attempts += 1;
      if (attempts < 25) {
        window.setTimeout(tryRenderGisButton, 150);
      }
    };

    tryRenderGisButton();
    return () => {
      cancelled = true;
    };
  }, [open, handleGisCredential]);

  if (!open) {
    return null;
  }

  const heading =
    reason === 'preview_limit'
      ? 'Sign in to continue listening'
      : reason === 'download_gate'
        ? 'Member account required'
        : 'Welcome to SGPC Media';

  const subtitle =
    reason === 'preview_limit'
      ? `You have reached the 3-minute guest preview${sermonTitle ? ` for "${sermonTitle}"` : ''}. Log in or create a free member account to listen to the full sermon.`
      : reason === 'download_gate'
        ? `Sign in or register for a free SGPC Media account to download sermons to your device and save messages for offline playback.`
        : 'Log in or register with your Gmail or any email account to listen without limits, download messages, and keep your playlists.';

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    clearRedirectError();
    setShowBrowserTabHelp(false);
    setBusyProvider('google');
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser) {
        onAuthenticated();
      }
    } catch (err) {
      const code = getAuthErrorCode(err);
      setErrorMsg(formatAuthErrorMessage(err));
      if (
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        setShowBrowserTabHelp(true);
      }
    } finally {
      setBusyProvider(null);
    }
  };

  const handleGoogleRedirect = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    clearRedirectError();
    setBusyProvider('google');
    try {
      await signInWithGoogleRedirect();
    } catch (err) {
      setErrorMsg(formatAuthErrorMessage(err));
      setBusyProvider(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    clearRedirectError();
    setBusyProvider('email');

    try {
      if (mode === 'reset') {
        await sendPasswordReset(email);
        setInfoMsg('Password reset link sent. Check your email inbox.');
        return;
      }
      if (mode === 'register') {
        await registerWithEmail(displayName, email, password);
      } else {
        await signInWithEmail(email, password);
      }
      onAuthenticated();
    } catch (err) {
      setErrorMsg(formatAuthErrorMessage(err));
    } finally {
      setBusyProvider(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="member-auth-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-md max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl bg-[#FBF9F5] border border-[#E6E0D6] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden flex justify-center pt-2.5 pb-1">
          <span className="w-10 h-1 rounded-full bg-[#D8D0C3]" aria-hidden="true" />
        </div>

        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-[#E6E0D6]">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest text-[#78716C] font-medium">
              Saving Grace Pentecostal Church
            </p>
            <h2
              id="member-auth-title"
              className="mt-1 text-2xl font-serif font-semibold text-[#1C1917]"
            >
              {heading}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#57534E] hover:bg-[#EFEAE0] transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <p className="text-sm text-[#44403C] leading-relaxed">{subtitle}</p>

          {/* Google / Gmail Direct Sign-In (GIS primary + Firebase Popup fallback) */}
          <div className="space-y-2">
            <div
              ref={gisButtonRef}
              className={gisRendered ? 'w-full flex justify-center min-h-[44px]' : 'hidden'}
            />

            {!gisRendered && (
              <button
                type="button"
                disabled={busyProvider !== null}
                onClick={handleGoogleSignIn}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-lg bg-white border border-[#D8D0C3] text-sm font-medium text-[#1C1917] hover:bg-[#F3EFE8] transition-colors inline-flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60"
              >
                <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>
                  {busyProvider === 'google'
                    ? 'Connecting Google account...'
                    : 'Continue with Google (Gmail)'}
                </span>
              </button>
            )}

            {gisRendered && (
              <div className="flex items-center justify-center">
                <button
                  type="button"
                  disabled={busyProvider !== null}
                  onClick={handleGoogleSignIn}
                  className="text-xs font-medium text-[#57534E] hover:text-[#1B4D3E] underline underline-offset-4 py-1 cursor-pointer disabled:opacity-60"
                >
                  {busyProvider === 'google'
                    ? 'Connecting Google account...'
                    : 'Or use standard Google popup'}
                </button>
              </div>
            )}
          </div>

          <div className="relative flex items-center justify-center">
            <div className="w-full border-t border-[#E6E0D6]" />
            <span className="bg-[#FBF9F5] px-3 text-xs text-[#78716C] whitespace-nowrap">
              or use any email address
            </span>
            <div className="w-full border-t border-[#E6E0D6]" />
          </div>

          {/* Mode Tabs */}
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#EFEAE0]">
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setShowBrowserTabHelp(false);
                }}
                className={`min-h-[40px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setShowBrowserTabHelp(false);
                }}
                className={`min-h-[40px] rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'signin'
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                Sign In
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs sm:text-sm text-[#9A3412] bg-[#9A3412]/10 px-3.5 py-3 rounded-lg leading-relaxed space-y-2.5">
              <p>{errorMsg}</p>
              {showBrowserTabHelp && (
                <div>
                  {inIframe ? (
                    <a
                      href={typeof window !== 'undefined' ? window.location.href : '/'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-[#9A3412]/30 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-2 transition-colors"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>Open SGPC Media in Full Browser Tab</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      disabled={busyProvider !== null}
                      onClick={handleGoogleRedirect}
                      className="min-h-[40px] px-3.5 py-2 rounded-lg bg-white border border-[#9A3412]/30 text-xs font-medium text-[#1C1917] hover:bg-[#F3EFE8] inline-flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <span>Sign in with Google Redirect Instead</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
          {infoMsg && (
            <p className="text-xs sm:text-sm text-[#14532D] bg-[#14532D]/10 px-3.5 py-2.5 rounded-lg leading-relaxed">
              {infoMsg}
            </p>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="member-auth-name"
                  className="block text-xs font-medium text-[#44403C] mb-1.5"
                >
                  Full Name
                </label>
                <div className="relative">
                  <UserIcon className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="member-auth-name"
                    type="text"
                    required
                    maxLength={100}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Grace Daniels"
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg bg-white border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="member-auth-email"
                className="block text-xs font-medium text-[#44403C] mb-1.5"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="member-auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg bg-white border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="member-auth-password"
                    className="block text-xs font-medium text-[#44403C]"
                  >
                    Password
                  </label>
                  {mode === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('reset');
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-xs font-medium text-[#1B4D3E] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="member-auth-password"
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'At least 6 characters' : 'Enter your password'}
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-lg bg-white border border-[#D8D0C3] text-sm text-[#1C1917] focus:outline-none focus:border-[#1B4D3E]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busyProvider !== null}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-[#1B4D3E] text-[#FBF9F5] text-sm font-medium hover:bg-[#143D31] transition-colors cursor-pointer disabled:opacity-60"
            >
              {busyProvider === 'email'
                ? 'Please wait...'
                : mode === 'reset'
                  ? 'Send Password Reset Email'
                  : mode === 'register'
                    ? 'Register & Continue Listening'
                    : 'Sign In & Continue'}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full min-h-[40px] text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>
        </div>
      </div>
    </div>
  );
};
