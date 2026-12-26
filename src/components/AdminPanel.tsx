import {
  AlertCircle,
  ArrowLeft,
  Check,
  Edit3,
  Eye,
  EyeOff,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  adminDeleteUser,
  adminUpdateUser,
  ANNOUNCEMENT_MESSAGE_MAX,
  ANNOUNCEMENT_TITLE_MAX,
  createAnnouncementAdmin,
  deleteAnnouncementAdmin,
  listAllAnnouncementsAdmin,
  listAllUsersAdmin,
  toggleAnnouncementAdmin,
  type Announcement,
} from '../lib/adminService';
import type { UserProfile } from '../lib/authService';
import { BIO_MAX_LENGTH, NAME_MAX_LENGTH, mapAuthError } from '../lib/authValidation';

interface AdminPanelProps {
  onNavigateHome: () => void;
}

type AdminTab = 'players' | 'announcements';
type SortKey = 'score' | 'newest' | 'name';

function formatDate(date: Date | null): string {
  if (!date) return '—';
  try {
    return date.toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function AdminPanel({ onNavigateHome }: AdminPanelProps) {
  const [tab, setTab] = useState<AdminTab>('players');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Search & sort
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('score');

  // Edit user modal
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editScore, setEditScore] = useState('0');
  const [savingUser, setSavingUser] = useState(false);

  // Inline confirm delete user / reset score
  const [confirmDeleteUid, setConfirmDeleteUid] = useState<string | null>(null);
  const [confirmResetUid, setConfirmResetUid] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  // New announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annActive, setAnnActive] = useState(true);
  const [creatingAnn, setCreatingAnn] = useState(false);
  const [busyAnnId, setBusyAnnId] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  };

  const loadData = useCallback(async (isRefresh = false) => {
    setError(null);
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [fetchedUsers, fetchedAnnouncements] = await Promise.all([
        listAllUsersAdmin(100),
        listAllAnnouncementsAdmin(),
      ]);
      setUsers(fetchedUsers);
      setAnnouncements(fetchedAnnouncements);
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  // Derived real stats from Firestore data
  const stats = useMemo(() => {
    const totalUsers = users.length;
    const topScore = users.reduce((max, u) => Math.max(max, u.bestScore), 0);
    const scoredUsers = users.filter((u) => u.bestScore > 0);
    const avgScore =
      scoredUsers.length > 0
        ? Math.round(scoredUsers.reduce((sum, u) => sum + u.bestScore, 0) / scoredUsers.length)
        : 0;
    const activeAnnouncements = announcements.filter((a) => a.active).length;
    return { totalUsers, topScore, avgScore, activeAnnouncements };
  }, [users, announcements]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? users.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.username.toLowerCase().includes(q) ||
            u.playerId.toLowerCase().includes(q)
        )
      : [...users];

    list.sort((a, b) => {
      if (sortBy === 'score') return b.bestScore - a.bestScore;
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      return (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0);
    });
    return list;
  }, [users, search, sortBy]);

  const openEditModal = (u: UserProfile) => {
    setEditingUser(u);
    setEditName(u.name);
    setEditBio(u.bio);
    setEditScore(String(u.bestScore));
    setError(null);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setError(null);

    const parsedScore = Number.parseInt(editScore, 10);
    if (!Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > 9999999) {
      setError('Best score must be a number between 0 and 9,999,999.');
      return;
    }

    setSavingUser(true);
    try {
      await adminUpdateUser(editingUser.uid, {
        name: editName,
        bio: editBio,
        bestScore: parsedScore,
      });
      setUsers((prev) =>
        prev.map((u) =>
          u.uid === editingUser.uid
            ? { ...u, name: editName.trim(), bio: editBio.trim(), bestScore: parsedScore }
            : u
        )
      );
      setEditingUser(null);
      showToast('Player updated.');
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
    } finally {
      setSavingUser(false);
    }
  };

  const handleResetScore = async (u: UserProfile) => {
    setBusyUid(u.uid);
    setError(null);
    try {
      await adminUpdateUser(u.uid, { name: u.name, bio: u.bio, bestScore: 0 });
      setUsers((prev) => prev.map((row) => (row.uid === u.uid ? { ...row, bestScore: 0 } : row)));
      setConfirmResetUid(null);
      showToast(`Reset score for @${u.username}.`);
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleDeleteUser = async (u: UserProfile) => {
    setBusyUid(u.uid);
    setError(null);
    try {
      await adminDeleteUser(u.uid, u.usernameLower);
      setUsers((prev) => prev.filter((row) => row.uid !== u.uid));
      setConfirmDeleteUid(null);
      showToast(`Deleted @${u.username}.`);
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
    } finally {
      setBusyUid(null);
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatingAnn(true);
    try {
      const created = await createAnnouncementAdmin({
        title: annTitle,
        message: annMessage,
        active: annActive,
      });
      setAnnouncements((prev) => [created, ...prev]);
      setAnnTitle('');
      setAnnMessage('');
      setAnnActive(true);
      showToast('Announcement published.');
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
    } finally {
      setCreatingAnn(false);
    }
  };

  const handleToggleAnnouncement = async (ann: Announcement) => {
    setBusyAnnId(ann.id);
    setError(null);
    try {
      await toggleAnnouncementAdmin(ann.id, !ann.active);
      setAnnouncements((prev) =>
        prev.map((a) => (a.id === ann.id ? { ...a, active: !ann.active } : a))
      );
      showToast(!ann.active ? 'Announcement visible.' : 'Announcement hidden.');
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
    } finally {
      setBusyAnnId(null);
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    setBusyAnnId(id);
    setError(null);
    try {
      await deleteAnnouncementAdmin(id);
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
      showToast('Announcement deleted.');
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
    } finally {
      setBusyAnnId(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-8">
      {/* Top Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={onNavigateHome}
            className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-[#8ea2c8] transition-colors hover:text-[#7ef9ff] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to game</span>
          </button>
          <h1 className="neon-text-cyan text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Admin Panel
          </h1>
          <p className="mt-1 text-sm text-[#8ea2c8]">
            Manage registered players, high scores, and live game announcements.
          </p>
        </div>

        <button
          type="button"
          disabled={refreshing || loading}
          onClick={() => void loadData(true)}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-lg border border-[#1f2e4f] bg-[#0c1222] px-4 py-2 text-sm font-medium text-[#c7d6f2] transition-colors hover:border-[#00f0ff]/45 hover:text-white disabled:opacity-60 whitespace-nowrap cursor-pointer"
        >
          <RefreshCw
            className={`h-4 w-4 ${refreshing ? 'animate-spin text-[#00f0ff]' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* Feedback Banner */}
      {toast && (
        <div
          role="status"
          className="mt-5 flex items-center gap-2 rounded-lg border border-[#10e88a]/35 bg-[#10e88a]/10 px-4 py-2.5 text-xs font-medium text-[#10e88a]"
        >
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{toast}</span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#ff2a85]/40 bg-[#ff2a85]/10 px-4 py-3 text-xs leading-relaxed text-[#ff9ec7]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff4d94]" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {/* Clean KPI Strip */}
      <div className="mt-6 grid grid-cols-2 gap-4 border-y border-[#1a2540] py-5 lg:grid-cols-4">
        <div>
          <div className="text-xs text-[#7c91ba]">Total Players</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-white">
            {loading ? '—' : stats.totalUsers}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#7c91ba]">Top High Score</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#7ef9ff]">
            {loading ? '—' : stats.topScore}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#7c91ba]">Average Score</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#10e88a]">
            {loading ? '—' : stats.avgScore}
          </div>
        </div>
        <div>
          <div className="text-xs text-[#7c91ba]">Live Banners</div>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-[#ffd666]">
            {loading ? '—' : stats.activeAnnouncements}
          </div>
        </div>
      </div>

      {/* Segmented Navigation Tabs */}
      <div className="mt-6 inline-flex w-fit items-center gap-1 rounded-lg bg-[#0c1222] p-1">
        <button
          type="button"
          onClick={() => setTab('players')}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'players'
              ? 'bg-[#1a2848] text-[#7ef9ff]'
              : 'text-[#8ea2c8] hover:text-white'
          }`}
        >
          <Users className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Players</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('announcements')}
          className={`inline-flex min-h-[40px] items-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
            tab === 'announcements'
              ? 'bg-[#1a2848] text-[#7ef9ff]'
              : 'text-[#8ea2c8] hover:text-white'
          }`}
        >
          <Megaphone className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Announcements</span>
        </button>
      </div>

      {/* Players Tab */}
      {tab === 'players' && (
        <section aria-label="Players management" className="mt-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6f86b3]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, username, or ID…"
                aria-label="Search players"
                className="min-h-[42px] w-full rounded-lg border border-[#1f2e4f] bg-[#0c1222] pl-10 pr-4 text-sm text-white placeholder-[#536891] focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-[#0c1222] p-1">
              {(
                [
                  { id: 'score', label: 'Top Score' },
                  { id: 'newest', label: 'Newest' },
                  { id: 'name', label: 'Name' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setSortBy(opt.id)}
                  className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    sortBy === opt.id
                      ? 'bg-[#1a2848] text-[#7ef9ff]'
                      : 'text-[#8ea2c8] hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-16 text-sm text-[#8ea2c8]">
              <Loader2 className="h-6 w-6 animate-spin text-[#00f0ff]" aria-hidden="true" />
              <span className="mt-3">Loading players…</span>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="mt-6 rounded-xl border border-[#1a2540] bg-[#0c1222] px-6 py-12 text-center text-sm text-[#8ea2c8]">
              {search ? 'No players matched your search.' : 'No registered players found yet.'}
            </div>
          ) : (
            <div className="mt-4 overflow-x-auto rounded-xl border border-[#1a2540] bg-[#0c1222]">
              <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-[#1a2540] text-xs font-medium text-[#7c91ba]">
                    <th className="px-4 py-3">Player</th>
                    <th className="px-4 py-3">User ID</th>
                    <th className="px-4 py-3 text-right">Best Score</th>
                    <th className="px-4 py-3">Joined</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#141e35]">
                  {filteredUsers.map((u) => {
                    const isBusy = busyUid === u.uid;
                    return (
                      <tr key={u.uid} className="transition-colors hover:bg-[#11192e]">
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-white">{u.name}</div>
                          <div className="font-mono text-xs text-[#7ef9ff]">@{u.username}</div>
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-[#a8b9db]">
                          {u.playerId}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-[#10e88a]">
                          {u.bestScore}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#8ea2c8] whitespace-nowrap">
                          {formatDate(u.createdAt)}
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-end gap-1.5">
                            {confirmDeleteUid === u.uid ? (
                              <div className="flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteUser(u)}
                                  className="font-semibold text-[#ff6ea8] hover:text-white cursor-pointer"
                                >
                                  {isBusy ? 'Deleting…' : 'Confirm'}
                                </button>
                                <span className="text-[#4a5e85]">/</span>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmDeleteUid(null)}
                                  className="text-[#8ea2c8] hover:text-white cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : confirmResetUid === u.uid ? (
                              <div className="flex items-center gap-2 text-xs">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleResetScore(u)}
                                  className="font-semibold text-[#ffd666] hover:text-white cursor-pointer"
                                >
                                  {isBusy ? 'Resetting…' : 'Reset'}
                                </button>
                                <span className="text-[#4a5e85]">/</span>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmResetUid(null)}
                                  className="text-[#8ea2c8] hover:text-white cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  onClick={() => openEditModal(u)}
                                  title="Edit player"
                                  aria-label={`Edit ${u.username}`}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#8ea2c8] transition-colors hover:bg-[#1a2848] hover:text-[#7ef9ff] cursor-pointer"
                                >
                                  <Edit3 className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmDeleteUid(null);
                                    setConfirmResetUid(u.uid);
                                  }}
                                  title="Reset score to 0"
                                  aria-label={`Reset score for ${u.username}`}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#8ea2c8] transition-colors hover:bg-[#1a2848] hover:text-[#ffd666] cursor-pointer"
                                >
                                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setConfirmResetUid(null);
                                    setConfirmDeleteUid(u.uid);
                                  }}
                                  title="Delete player profile"
                                  aria-label={`Delete ${u.username}`}
                                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#8ea2c8] transition-colors hover:bg-[#ff2a85]/18 hover:text-[#ff6ea8] cursor-pointer"
                                >
                                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Announcements Tab */}
      {tab === 'announcements' && (
        <section aria-label="Announcements management" className="mt-6 grid gap-6 lg:grid-cols-[360px_1fr]">
          {/* Create Announcement Form */}
          <form
            onSubmit={handleCreateAnnouncement}
            className="h-fit rounded-xl border border-[#1a2540] bg-[#0c1222] p-5 space-y-4"
          >
            <h2 className="text-base font-semibold text-white">New Announcement</h2>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="ann-title" className="text-xs font-medium text-[#b4c4e4]">
                  Title
                </label>
                <span className="font-mono text-xs tabular-nums text-[#6378a2]">
                  {annTitle.length}/{ANNOUNCEMENT_TITLE_MAX}
                </span>
              </div>
              <input
                id="ann-title"
                type="text"
                required
                maxLength={ANNOUNCEMENT_TITLE_MAX}
                disabled={creatingAnn}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="e.g. Weekend Challenge"
                className="min-h-[42px] w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] px-3.5 text-sm text-white placeholder-[#536891] focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="ann-message" className="text-xs font-medium text-[#b4c4e4]">
                  Message
                </label>
                <span className="font-mono text-xs tabular-nums text-[#6378a2]">
                  {annMessage.length}/{ANNOUNCEMENT_MESSAGE_MAX}
                </span>
              </div>
              <textarea
                id="ann-message"
                required
                rows={3}
                maxLength={ANNOUNCEMENT_MESSAGE_MAX}
                disabled={creatingAnn}
                value={annMessage}
                onChange={(e) => setAnnMessage(e.target.value)}
                placeholder="Short message shown to all players above the board…"
                className="w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] px-3.5 py-2.5 text-sm text-white placeholder-[#536891] focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs text-[#c7d6f2] cursor-pointer">
              <input
                type="checkbox"
                checked={annActive}
                onChange={(e) => setAnnActive(e.target.checked)}
                className="h-4 w-4 accent-[#00f0ff]"
              />
              <span>Show immediately on game screen</span>
            </label>

            <button
              type="submit"
              disabled={creatingAnn}
              className="neon-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-4 py-2 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] disabled:opacity-65 cursor-pointer"
            >
              {creatingAnn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Publishing…</span>
                </>
              ) : (
                <>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Publish</span>
                </>
              )}
            </button>
          </form>

          {/* Existing Announcements List */}
          <div className="space-y-3">
            {announcements.length === 0 ? (
              <div className="rounded-xl border border-[#1a2540] bg-[#0c1222] px-6 py-12 text-center text-sm text-[#8ea2c8]">
                No announcements yet. Publish one to display a banner on the game screen.
              </div>
            ) : (
              announcements.map((ann) => {
                const isBusy = busyAnnId === ann.id;
                return (
                  <article
                    key={ann.id}
                    className="rounded-xl border border-[#1a2540] bg-[#0c1222] p-5"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div className="min-w-0">
                        <h3 className="text-base font-semibold text-white">{ann.title}</h3>
                        <p className="mt-1 text-sm leading-relaxed text-[#a8b9db]">
                          {ann.message}
                        </p>
                        <p className="mt-2 text-xs text-[#7387b0]">
                          {ann.active ? 'Visible on home' : 'Hidden'} · {formatDate(ann.createdAt)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleToggleAnnouncement(ann)}
                          title={ann.active ? 'Hide announcement' : 'Show announcement'}
                          aria-label={ann.active ? 'Hide announcement' : 'Show announcement'}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#8ea2c8] transition-colors hover:bg-[#1a2848] hover:text-[#7ef9ff] cursor-pointer"
                        >
                          {ann.active ? (
                            <Eye className="h-4 w-4 text-[#10e88a]" aria-hidden="true" />
                          ) : (
                            <EyeOff className="h-4 w-4" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleDeleteAnnouncement(ann.id)}
                          title="Delete announcement"
                          aria-label="Delete announcement"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#8ea2c8] transition-colors hover:bg-[#ff2a85]/18 hover:text-[#ff6ea8] cursor-pointer"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Edit Player Modal */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-edit-user-title"
          onClick={() => !savingUser && setEditingUser(null)}
        >
          <form
            onSubmit={handleSaveUser}
            onClick={(e) => e.stopPropagation()}
            className="animate-overlay-in w-full max-w-md rounded-2xl border border-[#1a2540] bg-[#0c1222] p-6 shadow-2xl space-y-4"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="admin-edit-user-title" className="text-lg font-semibold text-white">
                  Edit Player
                </h2>
                <p className="font-mono text-xs text-[#7ef9ff]">
                  @{editingUser.username} · {editingUser.playerId}
                </p>
              </div>
              <button
                type="button"
                disabled={savingUser}
                onClick={() => setEditingUser(null)}
                aria-label="Close modal"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#8ea2c8] hover:bg-[#1a2848] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div>
              <label htmlFor="admin-edit-name" className="mb-1.5 block text-xs font-medium text-[#b4c4e4]">
                Display Name
              </label>
              <input
                id="admin-edit-name"
                type="text"
                required
                maxLength={NAME_MAX_LENGTH}
                disabled={savingUser}
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] px-3.5 text-sm text-white focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25"
              />
            </div>

            <div>
              <label htmlFor="admin-edit-score" className="mb-1.5 block text-xs font-medium text-[#b4c4e4]">
                Best Score
              </label>
              <input
                id="admin-edit-score"
                type="number"
                min={0}
                max={9999999}
                step={1}
                required
                disabled={savingUser}
                value={editScore}
                onChange={(e) => setEditScore(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] px-3.5 font-mono text-sm tabular-nums text-white focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25"
              />
            </div>

            <div>
              <label htmlFor="admin-edit-bio" className="mb-1.5 block text-xs font-medium text-[#b4c4e4]">
                Bio
              </label>
              <textarea
                id="admin-edit-bio"
                rows={2}
                maxLength={BIO_MAX_LENGTH}
                disabled={savingUser}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] px-3.5 py-2.5 text-sm text-white focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25"
              />
            </div>

            <div className="flex items-center gap-2.5 pt-2">
              <button
                type="submit"
                disabled={savingUser}
                className="neon-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-4 py-2 text-sm font-semibold text-[#060913] hover:bg-[#5ceeff] disabled:opacity-65 cursor-pointer"
              >
                {savingUser ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>Save</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={savingUser}
                onClick={() => setEditingUser(null)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-lg border border-[#1f2e4f] bg-[#070b16] px-5 py-2 text-sm font-medium text-[#b4c4e4] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
