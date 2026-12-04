import React, {createContext, useCallback, useContext, useEffect, useState} from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {auth, googleProvider, syncMemberProfile} from '../lib/firebase';

export interface MemberAuthContextValue {
  user: User | null;
  authReady: boolean;
  redirectError: string | null;
  clearRedirectError: () => void;
  signInWithGoogle: () => Promise<User | null>;
  signInWithGoogleIdToken: (idToken: string) => Promise<User>;
  signInWithGoogleRedirect: () => Promise<void>;
  registerWithEmail: (displayName: string, email: string, password: string) => Promise<User>;
  signInWithEmail: (email: string, password: string) => Promise<User>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOutMember: () => Promise<void>;
}

const MemberAuthContext = createContext<MemberAuthContextValue | null>(null);

export function isRunningInIframe(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function getAuthErrorCode(error: unknown): string {
  return typeof error === 'object' && error !== null && 'code' in error
    ? String((error as {code?: unknown}).code || '')
    : '';
}

export function formatAuthErrorMessage(error: unknown): string {
  const code = getAuthErrorCode(error);

  switch (code) {
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This member account has been disabled.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Please check your details and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a password with at least 6 characters.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return isRunningInIframe()
        ? 'The browser closed the Google sign-in popup inside this preview window. Open SGPC Media in a full browser tab below, or use your email address.'
        : 'Google sign-in was cancelled before finishing.';
    case 'auth/popup-blocked':
      return isRunningInIframe()
        ? 'Your mobile browser blocked the Google sign-in popup inside this preview window. Open SGPC Media in a full browser tab below to sign in with Google.'
        : 'Your browser blocked the Google sign-in popup. Allow popups or use redirect sign-in below.';
    case 'auth/operation-not-allowed':
      return 'Email & password sign-in is not enabled in Firebase Authentication yet. Please enable Email/Password in Firebase Console or continue with Google.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/network-request-failed':
      return 'Network error while connecting. Please check your internet connection.';
    default:
      return error instanceof Error && error.message
        ? error.message
        : 'Unable to complete sign-in. Please try again.';
  }
}

export const MemberAuthProvider: React.FC<{children: React.ReactNode}> = ({children}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [redirectError, setRedirectError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      if (!active) return;
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        const isGoogle = nextUser.providerData.some((p) => p.providerId === 'google.com');
        void syncMemberProfile(nextUser, isGoogle ? 'google' : 'password');
      }
    });

    if (!isRunningInIframe()) {
      void getRedirectResult(auth)
        .then((result) => {
          if (!active || !result?.user) return;
          void syncMemberProfile(result.user, 'google');
        })
        .catch((err) => {
          if (!active) return;
          setRedirectError(formatAuthErrorMessage(err));
        });
    }

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async (): Promise<User | null> => {
    try {
      const result = await signInWithPopup(auth, googleProvider);
      await syncMemberProfile(result.user, 'google');
      return result.user;
    } catch (err) {
      const code = getAuthErrorCode(err);
      if (
        !isRunningInIframe() &&
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return null;
      }
      throw err;
    }
  }, []);

  const signInWithGoogleIdToken = useCallback(async (idToken: string): Promise<User> => {
    const credential = GoogleAuthProvider.credential(idToken);
    const result = await signInWithCredential(auth, credential);
    await syncMemberProfile(result.user, 'google');
    return result.user;
  }, []);

  const signInWithGoogleRedirect = useCallback(async (): Promise<void> => {
    await signInWithRedirect(auth, googleProvider);
  }, []);

  const registerWithEmail = useCallback(
    async (displayName: string, email: string, password: string) => {
      const cleanName = displayName.trim().slice(0, 100);
      const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (cleanName) {
        await updateProfile(result.user, {displayName: cleanName});
      }
      await syncMemberProfile(result.user, 'password');
      return result.user;
    },
    [],
  );

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    const result = await signInWithEmailAndPassword(auth, email.trim(), password);
    await syncMemberProfile(result.user, 'password');
    return result.user;
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOutMember = useCallback(async () => {
    try {
      const gsi = (window as unknown as {google?: {accounts?: {id?: {disableAutoSelect?: () => void}}}})
        .google?.accounts?.id;
      gsi?.disableAutoSelect?.();
    } catch {
      // Ignore GIS cleanup errors
    }
    await signOut(auth);
  }, []);

  const clearRedirectError = useCallback(() => setRedirectError(null), []);

  return (
    <MemberAuthContext.Provider
      value={{
        user,
        authReady,
        redirectError,
        clearRedirectError,
        signInWithGoogle,
        signInWithGoogleIdToken,
        signInWithGoogleRedirect,
        registerWithEmail,
        signInWithEmail,
        sendPasswordReset,
        signOutMember,
      }}
    >
      {children}
    </MemberAuthContext.Provider>
  );
};

export function useMemberAuth(): MemberAuthContextValue {
  const ctx = useContext(MemberAuthContext);
  if (!ctx) {
    throw new Error('useMemberAuth must be used inside MemberAuthProvider');
  }
  return ctx;
}
