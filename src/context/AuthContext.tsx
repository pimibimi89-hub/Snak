import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { checkIsAdminUser } from '../lib/adminService';
import {
  fetchUserProfile,
  loginWithUsername,
  logoutUser,
  signInWithGoogle,
  signUpWithUsername,
  syncRemoteBestScore,
  updateUserProfile,
  type UserProfile,
} from '../lib/authService';
import { auth } from '../lib/firebase';
import { loadHighScore, saveHighScore } from '../lib/storage';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  authReady: boolean;
  profileLoading: boolean;
  signUp: (input: { name: string; username: string; password: string }) => Promise<UserProfile>;
  login: (input: { username: string; password: string }) => Promise<UserProfile | null>;
  loginWithGoogle: () => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: { name: string; bio: string }) => Promise<UserProfile | null>;
  syncBestScore: (score: number) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);

  const loadProfileForUser = useCallback(async (uid: string) => {
    setProfileLoading(true);
    try {
      const loaded = await fetchUserProfile(uid);
      setProfile(loaded);
      if (loaded && loaded.bestScore > loadHighScore()) {
        saveHighScore(loaded.bestScore);
      }
    } catch (err) {
      console.error('Failed to load user profile:', err);
      setProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        void Promise.all([
          loadProfileForUser(firebaseUser.uid),
          checkIsAdminUser(firebaseUser.uid),
        ])
          .then(([, adminFlag]) => {
            setIsAdmin(adminFlag);
          })
          .catch(() => {
            setIsAdmin(false);
          })
          .finally(() => {
            setAuthReady(true);
          });
      } else {
        setProfile(null);
        setIsAdmin(false);
        setProfileLoading(false);
        setAuthReady(true);
      }
    });

    return () => unsubscribe();
  }, [loadProfileForUser]);

  const signUp = useCallback(
    async (input: { name: string; username: string; password: string }) => {
      const created = await signUpWithUsername({
        ...input,
        initialBestScore: loadHighScore(),
      });
      setProfile(created);
      return created;
    },
    []
  );

  const login = useCallback(async (input: { username: string; password: string }) => {
    const loaded = await loginWithUsername(input);
    setProfile(loaded);
    if (loaded && loaded.bestScore > loadHighScore()) {
      saveHighScore(loaded.bestScore);
    }
    return loaded;
  }, []);

  const loginWithGoogle = useCallback(async () => {
    const loaded = await signInWithGoogle(loadHighScore());
    setProfile(loaded);
    if (loaded.bestScore > loadHighScore()) {
      saveHighScore(loaded.bestScore);
    }
    const adminFlag = await checkIsAdminUser(loaded.uid);
    setIsAdmin(adminFlag);
    return loaded;
  }, []);

  const logout = useCallback(async () => {
    await logoutUser();
    setProfile(null);
    setIsAdmin(false);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await loadProfileForUser(auth.currentUser.uid);
  }, [loadProfileForUser]);

  const updateProfile = useCallback(
    async (updates: { name: string; bio: string }) => {
      if (!auth.currentUser) throw new Error('You must be signed in to edit your profile.');
      const updated = await updateUserProfile(auth.currentUser.uid, updates);
      if (updated) setProfile(updated);
      return updated;
    },
    []
  );

  const syncBestScore = useCallback(
    async (score: number) => {
      const uid = auth.currentUser?.uid;
      if (!uid) return;
      const safe = Math.max(0, Math.min(9999999, Math.floor(score)));
      if (profile && safe <= profile.bestScore) return;
      try {
        await syncRemoteBestScore(uid, safe);
        setProfile((prev) => (prev ? { ...prev, bestScore: Math.max(prev.bestScore, safe) } : prev));
      } catch (err) {
        console.warn('Could not sync high score to cloud:', err);
      }
    },
    [profile]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      isAdmin,
      authReady,
      profileLoading,
      signUp,
      login,
      loginWithGoogle,
      logout,
      refreshProfile,
      updateProfile,
      syncBestScore,
    }),
    [
      user,
      profile,
      isAdmin,
      authReady,
      profileLoading,
      signUp,
      login,
      loginWithGoogle,
      logout,
      refreshProfile,
      updateProfile,
      syncBestScore,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider.');
  }
  return ctx;
}
