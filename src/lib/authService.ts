import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile as updateFirebaseAuthProfile,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  Timestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  buildUsernameCandidate,
  generatePlayerId,
  NAME_MAX_LENGTH,
  normalizeUsername,
  USERNAME_MAX_LENGTH,
  usernameToAuthEmail,
  validateBio,
  validateName,
  validatePassword,
  validateUsername,
} from './authValidation';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export interface UserProfile {
  uid: string;
  playerId: string;
  name: string;
  username: string;
  usernameLower: string;
  bio: string;
  bestScore: number;
  createdAt: Date | null;
  updatedAt: Date | null;
}

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function mapProfileDoc(data: Record<string, unknown>): UserProfile {
  return {
    uid: String(data.uid ?? ''),
    playerId: String(data.playerId ?? ''),
    name: String(data.name ?? ''),
    username: String(data.username ?? ''),
    usernameLower: String(data.usernameLower ?? ''),
    bio: String(data.bio ?? ''),
    bestScore: typeof data.bestScore === 'number' && Number.isFinite(data.bestScore) ? Math.floor(data.bestScore) : 0,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function checkUsernameAvailability(username: string): Promise<{
  available: boolean;
  error: string | null;
}> {
  const formatError = validateUsername(username);
  if (formatError) {
    return { available: false, error: formatError };
  }

  const lower = normalizeUsername(username);
  const path = `usernames/${lower}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', lower));
    return { available: !snap.exists(), error: null };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return mapProfileDoc(snap.data() as Record<string, unknown>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function signUpWithUsername(input: {
  name: string;
  username: string;
  password: string;
  initialBestScore?: number;
}): Promise<UserProfile> {
  const nameErr = validateName(input.name);
  if (nameErr) throw new Error(nameErr);

  const usernameErr = validateUsername(input.username);
  if (usernameErr) throw new Error(usernameErr);

  const passwordErr = validatePassword(input.password);
  if (passwordErr) throw new Error(passwordErr);

  const cleanName = input.name.trim();
  const cleanUsername = input.username.trim();
  const usernameLower = normalizeUsername(cleanUsername);
  const authEmail = usernameToAuthEmail(usernameLower);

  // Check Firestore uniqueness registry before creating the Auth account
  const availability = await checkUsernameAvailability(usernameLower);
  if (!availability.available) {
    throw new Error(availability.error ?? 'That username is already taken.');
  }

  const credential = await createUserWithEmailAndPassword(auth, authEmail, input.password);
  const user = credential.user;
  const playerId = generatePlayerId();
  const safeBestScore = Math.max(
    0,
    Math.min(9999999, Math.floor(input.initialBestScore ?? 0))
  );

  // Update Auth displayName (no password ever stored in Firestore)
  await updateFirebaseAuthProfile(user, { displayName: cleanName }).catch(() => {
    // Non-fatal if display name update fails
  });

  // Atomically reserve username and create owner-only profile document
  const batch = writeBatch(db);
  const usernameRef = doc(db, 'usernames', usernameLower);
  const userRef = doc(db, 'users', user.uid);

  batch.set(usernameRef, {
    uid: user.uid,
    username: usernameLower,
    createdAt: serverTimestamp(),
  });

  batch.set(userRef, {
    uid: user.uid,
    playerId,
    name: cleanName,
    username: cleanUsername,
    usernameLower,
    bio: '',
    bestScore: safeBestScore,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    // Roll back Auth user if atomic reservation fails (e.g., concurrent username claim)
    await user.delete().catch(() => {
      // Ignore rollback failure
    });
    const message = error instanceof Error ? error.message : String(error);
    if (message.includes('PERMISSION_DENIED') || message.includes('already-exists')) {
      throw new Error('That username is already taken. Please choose another one.');
    }
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  const createdProfile = await fetchUserProfile(user.uid);
  if (createdProfile) {
    return createdProfile;
  }

  return {
    uid: user.uid,
    playerId,
    name: cleanName,
    username: cleanUsername,
    usernameLower,
    bio: '',
    bestScore: safeBestScore,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function loginWithUsername(input: {
  username: string;
  password: string;
}): Promise<UserProfile | null> {
  const usernameErr = validateUsername(input.username);
  if (usernameErr) throw new Error(usernameErr);

  if (!input.password) {
    throw new Error('Please enter your password.');
  }

  const usernameLower = normalizeUsername(input.username);
  const authEmail = usernameToAuthEmail(usernameLower);

  const credential = await signInWithEmailAndPassword(auth, authEmail, input.password);
  return fetchUserProfile(credential.user.uid);
}

export async function signInWithGoogle(initialBestScore = 0): Promise<UserProfile> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const credential = await signInWithPopup(auth, provider);
  const user = credential.user;

  // Returning Google user — reuse existing Firestore profile
  const existing = await fetchUserProfile(user.uid);
  if (existing) {
    return existing;
  }

  // First-time Google user — atomically allocate a unique username & profile
  const rawName = (user.displayName?.trim() || user.email?.split('@')[0] || 'Player').slice(
    0,
    NAME_MAX_LENGTH
  );
  const baseUsername = buildUsernameCandidate(user.displayName, user.email);
  const playerId = generatePlayerId();
  const safeBestScore = Math.max(0, Math.min(9999999, Math.floor(initialBestScore)));

  let chosenUsername = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    const suffix =
      attempt === 0 ? '' : `_${Math.floor(100 + Math.random() * 8999).toString()}`;
    const maxBase = USERNAME_MAX_LENGTH - suffix.length;
    const candidate = `${baseUsername.slice(0, maxBase).replace(/_+$/g, '') || 'player'}${suffix}`;
    const snap = await getDoc(doc(db, 'usernames', candidate));
    if (!snap.exists()) {
      chosenUsername = candidate;
      break;
    }
  }

  if (!chosenUsername) {
    const fallbackSuffix = Math.floor(10000 + Math.random() * 89999).toString();
    chosenUsername = `player_${fallbackSuffix}`.slice(0, USERNAME_MAX_LENGTH);
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'usernames', chosenUsername), {
    uid: user.uid,
    username: chosenUsername,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', user.uid), {
    uid: user.uid,
    playerId,
    name: rawName,
    username: chosenUsername,
    usernameLower: chosenUsername,
    bio: '',
    bestScore: safeBestScore,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  const created = await fetchUserProfile(user.uid);
  if (created) {
    return created;
  }

  return {
    uid: user.uid,
    playerId,
    name: rawName,
    username: chosenUsername,
    usernameLower: chosenUsername,
    bio: '',
    bestScore: safeBestScore,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function updateUserProfile(
  uid: string,
  updates: { name: string; bio: string }
): Promise<UserProfile | null> {
  const nameErr = validateName(updates.name);
  if (nameErr) throw new Error(nameErr);

  const bioErr = validateBio(updates.bio);
  if (bioErr) throw new Error(bioErr);

  const cleanName = updates.name.trim();
  const cleanBio = updates.bio.trim();
  const path = `users/${uid}`;

  try {
    await updateDoc(doc(db, 'users', uid), {
      name: cleanName,
      bio: cleanBio,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  if (auth.currentUser && auth.currentUser.uid === uid) {
    await updateFirebaseAuthProfile(auth.currentUser, { displayName: cleanName }).catch(() => {
      // Non-fatal
    });
  }

  return fetchUserProfile(uid);
}

export async function syncRemoteBestScore(uid: string, score: number): Promise<void> {
  const safeScore = Math.max(0, Math.min(9999999, Math.floor(score)));
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      bestScore: safeScore,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
