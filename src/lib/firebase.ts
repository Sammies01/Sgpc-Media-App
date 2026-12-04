import {initializeApp} from 'firebase/app';
import {getAuth, GoogleAuthProvider, type User} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  initializeFirestore,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(
  app,
  {experimentalAutoDetectLongPolling: true},
  firebaseConfig.firestoreDatabaseId,
);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({prompt: 'select_account'});

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();

const inFlightProfileSyncs = new Map<string, Promise<void>>();

export async function syncMemberProfile(
  user: User,
  provider: 'google' | 'password',
): Promise<void> {
  const existingSync = inFlightProfileSyncs.get(user.uid);
  if (existingSync) {
    return existingSync;
  }

  const syncTask = (async () => {
    const profilePath = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);

    const rawEmail = (user.email || '').trim() || `${user.uid}@member.local`;
    const cleanEmail = (rawEmail.length >= 3 ? rawEmail : `${user.uid}@member.local`).slice(0, 254);

    const emailPrefix = cleanEmail.split('@')[0]?.trim() || '';
    const rawName = (user.displayName || '').trim() || emailPrefix || 'Church Member';
    const cleanName = rawName.slice(0, 100);

    let exists = false;
    try {
      const snap = await getDocFromServer(ref);
      exists = snap.exists();
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.toLowerCase().includes('permission')) {
        handleFirestoreError(error, OperationType.GET, profilePath);
      }
      return;
    }

    try {
      if (!exists) {
        await setDoc(ref, {
          uid: user.uid,
          email: cleanEmail,
          displayName: cleanName,
          provider,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        await updateDoc(ref, {
          email: cleanEmail,
          displayName: cleanName,
          provider,
          updatedAt: serverTimestamp(),
        });
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : '';
      if (msg.toLowerCase().includes('permission')) {
        // Handle concurrent creation race cleanly if the doc now exists on server
        if (!exists) {
          try {
            const recheck = await getDocFromServer(ref);
            if (recheck.exists()) {
              await updateDoc(ref, {
                email: cleanEmail,
                displayName: cleanName,
                provider,
                updatedAt: serverTimestamp(),
              });
              return;
            }
          } catch {
            // Fall through to structured permission error reporting
          }
        }
        handleFirestoreError(
          error,
          exists ? OperationType.UPDATE : OperationType.CREATE,
          profilePath,
        );
      }
    }
  })().finally(() => {
    inFlightProfileSyncs.delete(user.uid);
  });

  inFlightProfileSyncs.set(user.uid, syncTask);
  return syncTask;
}
