import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { BIO_MAX_LENGTH, NAME_MAX_LENGTH, validateBio, validateName } from './authValidation';
import type { UserProfile } from './authService';
import { auth, db, handleFirestoreError, OperationType } from './firebase';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'pimibimi89@gmail.com';
export const ANNOUNCEMENT_TITLE_MAX = 80;
export const ANNOUNCEMENT_MESSAGE_MAX = 200;

export interface Announcement {
  id: string;
  title: string;
  message: string;
  active: boolean;
  createdBy: string;
  createdAt: Date | null;
  updatedAt: Date | null;
}

function toDate(value: unknown): Date | null {
  if (value instanceof Timestamp) return value.toDate();
  if (value instanceof Date) return value;
  return null;
}

function mapUser(id: string, data: Record<string, unknown>): UserProfile {
  return {
    uid: String(data.uid ?? id),
    playerId: String(data.playerId ?? ''),
    name: String(data.name ?? ''),
    username: String(data.username ?? ''),
    usernameLower: String(data.usernameLower ?? ''),
    bio: String(data.bio ?? ''),
    bestScore:
      typeof data.bestScore === 'number' && Number.isFinite(data.bestScore)
        ? Math.floor(data.bestScore)
        : 0,
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

function mapAnnouncement(id: string, data: Record<string, unknown>): Announcement {
  return {
    id,
    title: String(data.title ?? ''),
    message: String(data.message ?? ''),
    active: Boolean(data.active),
    createdBy: String(data.createdBy ?? ''),
    createdAt: toDate(data.createdAt),
    updatedAt: toDate(data.updatedAt),
  };
}

export async function checkIsAdminUser(uid: string): Promise<boolean> {
  const current = auth.currentUser;
  if (!current || current.uid !== uid) return false;

  const primaryEmail = current.email?.toLowerCase();
  const googleEmail = current.providerData
    .find((p) => p.providerId === 'google.com')
    ?.email?.toLowerCase();

  if (
    (current.emailVerified && primaryEmail === BOOTSTRAPPED_ADMIN_EMAIL) ||
    googleEmail === BOOTSTRAPPED_ADMIN_EMAIL
  ) {
    return true;
  }

  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function listAllUsersAdmin(maxCount = 100): Promise<UserProfile[]> {
  const path = 'users';
  try {
    const q = query(
      collection(db, path),
      orderBy('createdAt', 'desc'),
      limit(Math.min(100, Math.max(1, maxCount)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapUser(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateUser(
  uid: string,
  updates: { name: string; bio: string; bestScore: number }
): Promise<void> {
  const nameErr = validateName(updates.name);
  if (nameErr) throw new Error(nameErr);

  const bioErr = validateBio(updates.bio);
  if (bioErr) throw new Error(bioErr);

  const cleanScore = Math.max(0, Math.min(9999999, Math.floor(updates.bestScore)));
  if (!Number.isFinite(cleanScore)) {
    throw new Error('Please enter a valid score.');
  }

  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      name: updates.name.trim().slice(0, NAME_MAX_LENGTH),
      bio: updates.bio.trim().slice(0, BIO_MAX_LENGTH),
      bestScore: cleanScore,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminDeleteUser(uid: string, usernameLower: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'users', uid));
  if (usernameLower) {
    batch.delete(doc(db, 'usernames', usernameLower));
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}

export async function listActiveAnnouncements(): Promise<Announcement[]> {
  const path = 'announcements';
  try {
    const q = query(
      collection(db, path),
      where('active', '==', true),
      limit(3)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapAnnouncement(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch {
    // Do not interrupt gameplay if offline or rules aren't yet refreshed
    return [];
  }
}

export async function listAllAnnouncementsAdmin(): Promise<Announcement[]> {
  const path = 'announcements';
  try {
    const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => mapAnnouncement(d.id, d.data() as Record<string, unknown>));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAnnouncementAdmin(input: {
  title: string;
  message: string;
  active: boolean;
}): Promise<Announcement> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Admin authentication required.');

  const title = input.title.trim();
  const message = input.message.trim();

  if (!title || title.length > ANNOUNCEMENT_TITLE_MAX) {
    throw new Error(`Title must be between 1 and ${ANNOUNCEMENT_TITLE_MAX} characters.`);
  }
  if (!message || message.length > ANNOUNCEMENT_MESSAGE_MAX) {
    throw new Error(`Message must be between 1 and ${ANNOUNCEMENT_MESSAGE_MAX} characters.`);
  }

  const ref = doc(collection(db, 'announcements'));
  const path = `announcements/${ref.id}`;
  try {
    await setDoc(ref, {
      title,
      message,
      active: Boolean(input.active),
      createdBy: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    id: ref.id,
    title,
    message,
    active: Boolean(input.active),
    createdBy: uid,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

export async function toggleAnnouncementAdmin(id: string, nextActive: boolean): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await updateDoc(doc(db, 'announcements', id), {
      active: nextActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAnnouncementAdmin(id: string): Promise<void> {
  const path = `announcements/${id}`;
  try {
    await deleteDoc(doc(db, 'announcements', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
