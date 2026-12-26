import {
  AlertCircle,
  ArrowLeft,
  Check,
  Copy,
  Edit3,
  Loader2,
  LogOut,
  Save,
  Shield,
  X,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  BIO_MAX_LENGTH,
  mapAuthError,
  NAME_MAX_LENGTH,
  validateBio,
  validateName,
} from '../lib/authValidation';

interface ProfilePageProps {
  onNavigateHome: () => void;
  onLoggedOut: () => void;
  onNavigateAdmin?: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function ProfilePage({ onNavigateHome, onLoggedOut, onNavigateAdmin }: ProfilePageProps) {
  const { user, profile, isAdmin, profileLoading, updateProfile, logout, refreshProfile } = useAuth();

  const [editing, setEditing] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [bioDraft, setBioDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (profile) {
      setNameDraft(profile.name);
      setBioDraft(profile.bio);
    }
  }, [profile]);

  const handleCopyPlayerId = async () => {
    if (!profile?.playerId) return;
    try {
      await navigator.clipboard.writeText(profile.playerId);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // Clipboard API unavailable in some non-HTTPS contexts
    }
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const nameErr = validateName(nameDraft);
    if (nameErr) {
      setError(nameErr);
      return;
    }

    const bioErr = validateBio(bioDraft);
    if (bioErr) {
      setError(bioErr);
      return;
    }

    setSaving(true);
    try {
      await updateProfile({ name: nameDraft, bio: bioDraft });
      setEditing(false);
      setSuccessMsg('Profile updated.');
      window.setTimeout(() => setSuccessMsg(null), 2600);
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      onLoggedOut();
    } catch (err) {
      setError(mapAuthError(err, 'profile'));
      setLoggingOut(false);
    }
  };

  if (profileLoading && !profile) {
    return (
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-4 py-16">
        <Loader2 className="h-7 w-7 animate-spin text-[#00f0ff]" aria-hidden="true" />
        <p className="mt-3 text-sm text-[#8ea2c8]">Loading profile…</p>
      </div>
    );
  }

  const displayName = profile?.name || user?.displayName || 'Player';
  const memberSince = profile?.createdAt
    ? profile.createdAt.toLocaleDateString(undefined, {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
      })
    : 'Recently joined';

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 py-6 sm:px-6 sm:py-10">
      <button
        type="button"
        onClick={onNavigateHome}
        className="mb-6 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[#8ea2c8] transition-colors hover:text-[#7ef9ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] rounded-md cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to game</span>
      </button>

      <div className="animate-overlay-in rounded-2xl border border-[#1a2540] bg-[#0c1222]/95 p-6 shadow-2xl sm:p-8">
        {/* Profile Header */}
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4 min-w-0">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-[#00f0ff]/40 bg-[#00f0ff]/12 font-mono text-xl font-bold text-[#7ef9ff]">
              {getInitials(displayName)}
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-bold tracking-tight text-white">
                {displayName}
              </h1>
              <p className="mt-0.5 truncate font-mono text-sm text-[#7ef9ff]">
                @{profile?.username ?? 'account'}
              </p>
            </div>
          </div>

          {!editing && profile && (
            <button
              type="button"
              onClick={() => {
                setNameDraft(profile.name);
                setBioDraft(profile.bio);
                setError(null);
                setSuccessMsg(null);
                setEditing(true);
              }}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-[#00f0ff]/35 bg-[#00f0ff]/10 px-4 py-2 text-sm font-medium text-[#7ef9ff] transition-colors hover:border-[#00f0ff]/60 hover:bg-[#00f0ff]/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Edit3 className="h-4 w-4" aria-hidden="true" />
              <span>Edit Profile</span>
            </button>
          )}
        </div>

        {/* Prominent Admin Panel Access Banner for verified admins */}
        {isAdmin && onNavigateAdmin && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-4 py-3">
            <div className="flex items-center gap-2.5 text-sm font-medium text-[#7ef9ff]">
              <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Admin access enabled</span>
            </div>
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="neon-btn-primary inline-flex min-h-[38px] items-center justify-center rounded-lg bg-[#00f0ff] px-4 py-1.5 text-xs font-semibold text-[#060913] hover:bg-[#5ceeff] whitespace-nowrap cursor-pointer"
            >
              Open Admin Panel
            </button>
          </div>
        )}

        {/* Active session indicator for owner clarity */}
        {user && (
          <p className="mt-4 text-xs text-[#7387b0]">
            Signed in as{' '}
            <span className="font-mono text-[#c7d6f2]">
              {user.email && !user.email.endsWith('@users.neonsnake.app')
                ? user.email
                : `@${profile?.username ?? 'account'} (Username & Password)`}
            </span>
          </p>
        )}

        {/* Missing profile recovery state */}
        {!profile && (
          <div className="mt-6 rounded-xl border border-[#ffb800]/35 bg-[#ffb800]/10 p-4 text-sm text-[#ffd666]">
            <p>We couldn&apos;t load your profile document from Firestore.</p>
            <button
              type="button"
              onClick={() => void refreshProfile()}
              className="mt-3 inline-flex min-h-[38px] items-center justify-center rounded-lg border border-[#ffb800]/45 px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#ffb800]/20 cursor-pointer"
            >
              Retry
            </button>
          </div>
        )}

        {/* Messages */}
        {successMsg && (
          <div
            role="status"
            className="mt-5 flex items-center gap-2 rounded-lg border border-[#10e88a]/35 bg-[#10e88a]/10 px-3.5 py-2.5 text-xs font-medium text-[#10e88a]"
          >
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{successMsg}</span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#ff2a85]/40 bg-[#ff2a85]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#ff9ec7]"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff4d94]" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        {/* Account Details or Edit Profile Form */}
        {editing && profile ? (
          <form onSubmit={handleSave} noValidate className="mt-6 space-y-4 border-t border-[#1a2540] pt-6">
            <div>
              <label
                htmlFor="profile-name"
                className="mb-1.5 block text-xs font-medium text-[#b4c4e4]"
              >
                Display Name
              </label>
              <input
                id="profile-name"
                type="text"
                maxLength={NAME_MAX_LENGTH}
                required
                disabled={saving}
                value={nameDraft}
                onChange={(e) => {
                  setNameDraft(e.target.value);
                  if (error) setError(null);
                }}
                className="min-h-[44px] w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] px-4 text-sm text-white placeholder-[#536891] transition-colors focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25 disabled:opacity-60"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="profile-bio" className="text-xs font-medium text-[#b4c4e4]">
                  Bio (optional)
                </label>
                <span className="font-mono text-xs tabular-nums text-[#6378a2]">
                  {bioDraft.length}/{BIO_MAX_LENGTH}
                </span>
              </div>
              <textarea
                id="profile-bio"
                rows={3}
                maxLength={BIO_MAX_LENGTH}
                disabled={saving}
                value={bioDraft}
                onChange={(e) => {
                  setBioDraft(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Write a short note about your arcade style…"
                className="w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] px-4 py-3 text-sm text-white placeholder-[#536891] transition-colors focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25 disabled:opacity-60"
              />
            </div>

            <div className="rounded-lg border border-[#162039] bg-[#070b16]/60 px-4 py-3 text-xs text-[#7c91ba]">
              Username (<span className="font-mono text-[#c7d6f2]">@{profile.username}</span>) and
              User ID (<span className="font-mono text-[#c7d6f2]">{profile.playerId}</span>) are
              fixed unique identifiers.
            </div>

            <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
              <button
                type="submit"
                disabled={saving}
                className="neon-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-5 py-2.5 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] disabled:opacity-65 cursor-pointer"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Saving…</span>
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" aria-hidden="true" />
                    <span>Save Changes</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setEditing(false);
                  setError(null);
                }}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#1f2e4f] bg-[#070b16] px-5 py-2.5 text-sm font-medium text-[#b4c4e4] transition-colors hover:border-[#324a7c] hover:text-white cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            </div>
          </form>
        ) : (
          <div className="mt-6 space-y-5 border-t border-[#1a2540] pt-6">
            {/* Unique User ID row */}
            <div className="flex items-center justify-between gap-4 border-b border-[#141e35] pb-4">
              <div>
                <div className="text-xs text-[#7c91ba]">Unique User ID</div>
                <div className="mt-1 font-mono text-base font-semibold tabular-nums text-white">
                  {profile?.playerId ?? 'Pending'}
                </div>
              </div>
              {profile?.playerId && (
                <button
                  type="button"
                  onClick={handleCopyPlayerId}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#1f2e4f] bg-[#070b16] px-3 py-1.5 text-xs font-medium text-[#b4c4e4] transition-colors hover:border-[#00f0ff]/45 hover:text-[#7ef9ff] whitespace-nowrap cursor-pointer"
                  aria-label="Copy unique User ID"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#10e88a]" aria-hidden="true" />
                      <span className="text-[#10e88a]">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {/* Key Info Grid */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="text-xs text-[#7c91ba]">Name</div>
                <div className="mt-1 text-sm font-medium text-white">{displayName}</div>
              </div>
              <div>
                <div className="text-xs text-[#7c91ba]">Username</div>
                <div className="mt-1 font-mono text-sm text-[#7ef9ff]">
                  @{profile?.username ?? 'account'}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#7c91ba]">Cloud High Score</div>
                <div className="mt-1 font-mono text-lg font-bold tabular-nums text-[#10e88a]">
                  {profile?.bestScore ?? 0}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#7c91ba]">Member Since</div>
                <div className="mt-1 text-sm text-[#c7d6f2]">{memberSince}</div>
              </div>
            </div>

            {/* Bio */}
            {profile?.bio && (
              <div className="border-t border-[#141e35] pt-4">
                <div className="text-xs text-[#7c91ba]">Bio</div>
                <p className="mt-1.5 text-sm leading-relaxed text-[#c7d6f2]">{profile.bio}</p>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-col gap-2.5 border-t border-[#1a2540] pt-5 sm:flex-row">
              <button
                type="button"
                onClick={onNavigateHome}
                className="neon-btn-primary inline-flex min-h-[44px] flex-1 items-center justify-center rounded-lg bg-[#00f0ff] px-5 py-2.5 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] cursor-pointer"
              >
                Play Neon Snake
              </button>
              {isAdmin && onNavigateAdmin && (
                <button
                  type="button"
                  onClick={onNavigateAdmin}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-5 py-2.5 text-sm font-medium text-[#7ef9ff] transition-colors hover:border-[#00f0ff]/70 hover:bg-[#00f0ff]/18 whitespace-nowrap cursor-pointer"
                >
                  <Shield className="h-4 w-4" aria-hidden="true" />
                  <span>Admin Panel</span>
                </button>
              )}
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#ff2a85]/40 bg-[#ff2a85]/10 px-5 py-2.5 text-sm font-medium text-[#ff9ec7] transition-colors hover:border-[#ff2a85]/70 hover:bg-[#ff2a85]/18 hover:text-white disabled:opacity-65 cursor-pointer"
              >
                {loggingOut ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Logging out…</span>
                  </>
                ) : (
                  <>
                    <LogOut className="h-4 w-4" aria-hidden="true" />
                    <span>Logout</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
