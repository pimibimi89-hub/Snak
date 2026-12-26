import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  User,
  AtSign,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useAuth } from '../context/AuthContext';
import { checkUsernameAvailability } from '../lib/authService';
import {
  mapAuthError,
  NAME_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  validateName,
  validatePassword,
  validateUsername,
} from '../lib/authValidation';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SignUpPageProps {
  onSuccess: () => void;
  onNavigateLogin: () => void;
  onNavigateHome: () => void;
}

type AvailabilityState = 'idle' | 'checking' | 'available' | 'taken' | 'invalid';

export function SignUpPage({
  onSuccess,
  onNavigateLogin,
  onNavigateHome,
}: SignUpPageProps) {
  const { signUp, loginWithGoogle } = useAuth();

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [availability, setAvailability] = useState<AvailabilityState>('idle');
  const [availabilityMsg, setAvailabilityMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setGoogleLoading(true);
    try {
      await loginWithGoogle();
      onSuccess();
    } catch (err) {
      setError(mapAuthError(err, 'signup'));
    } finally {
      setGoogleLoading(false);
    }
  };

  // Debounced live check for unique username
  useEffect(() => {
    const trimmed = username.trim();
    if (!trimmed) {
      setAvailability('idle');
      setAvailabilityMsg(null);
      return;
    }

    const formatErr = validateUsername(trimmed);
    if (formatErr) {
      setAvailability('invalid');
      setAvailabilityMsg(formatErr);
      return;
    }

    setAvailability('checking');
    setAvailabilityMsg('Checking availability…');

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const res = await checkUsernameAvailability(trimmed);
        if (cancelled) return;
        if (res.error) {
          setAvailability('invalid');
          setAvailabilityMsg(res.error);
        } else if (res.available) {
          setAvailability('available');
          setAvailabilityMsg('Username is available');
        } else {
          setAvailability('taken');
          setAvailabilityMsg('Username is already taken');
        }
      } catch {
        if (cancelled) return;
        setAvailability('idle');
        setAvailabilityMsg(null);
      }
    }, 360);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [username]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const nameErr = validateName(name);
    if (nameErr) {
      setError(nameErr);
      return;
    }

    const userErr = validateUsername(username);
    if (userErr) {
      setError(userErr);
      return;
    }

    if (availability === 'taken') {
      setError('That username is already taken. Please choose another one.');
      return;
    }

    const passErr = validatePassword(password);
    if (passErr) {
      setError(passErr);
      return;
    }

    setSubmitting(true);
    try {
      await signUp({ name, username, password });
      onSuccess();
    } catch (err) {
      setError(mapAuthError(err, 'signup'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8 sm:py-12">
      <button
        type="button"
        onClick={onNavigateHome}
        className="mb-6 inline-flex w-fit items-center gap-1.5 text-sm font-medium text-[#8ea2c8] transition-colors hover:text-[#7ef9ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] rounded-md cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to game</span>
      </button>

      <div className="animate-overlay-in rounded-2xl border border-[#1a2540] bg-[#0c1222]/95 p-6 shadow-2xl sm:p-8">
        <div>
          <h1 className="neon-text-cyan text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Create Account
          </h1>
          <p className="mt-1.5 text-sm text-[#9fb2d6]">
            Register with your name, a unique username, and a password.
          </p>
        </div>

        <div className="mt-6">
          <GoogleSignInButton
            loading={googleLoading}
            disabled={submitting}
            label="Continue with Google"
            onClick={handleGoogleSignIn}
          />
        </div>

        <div className="my-5 flex items-center gap-3 text-xs text-[#6378a2]">
          <div className="h-px flex-1 bg-[#1a2540]" />
          <span>or</span>
          <div className="h-px flex-1 bg-[#1a2540]" />
        </div>

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* Name field */}
          <div>
            <label htmlFor="signup-name" className="mb-1.5 block text-xs font-medium text-[#b4c4e4]">
              Name
            </label>
            <div className="relative">
              <User
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6f86b3]"
                aria-hidden="true"
              />
              <input
                id="signup-name"
                name="name"
                type="text"
                autoComplete="name"
                maxLength={NAME_MAX_LENGTH}
                required
                disabled={submitting}
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="Enter your name"
                className="min-h-[46px] w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] pl-10 pr-4 text-sm text-white placeholder-[#536891] transition-colors focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25 disabled:opacity-60"
              />
            </div>
          </div>

          {/* Username field */}
          <div>
            <label
              htmlFor="signup-username"
              className="mb-1.5 block text-xs font-medium text-[#b4c4e4]"
            >
              Username
            </label>
            <div className="relative">
              <AtSign
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6f86b3]"
                aria-hidden="true"
              />
              <input
                id="signup-username"
                name="username"
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                minLength={USERNAME_MIN_LENGTH}
                maxLength={USERNAME_MAX_LENGTH}
                required
                disabled={submitting}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value.replace(/\s+/g, ''));
                  if (error) setError(null);
                }}
                placeholder="e.g. neon_player"
                className={`min-h-[46px] w-full rounded-lg border bg-[#070b16] pl-10 pr-10 text-sm text-white placeholder-[#536891] transition-colors focus:outline-none focus:ring-2 disabled:opacity-60 ${
                  availability === 'taken' || availability === 'invalid'
                    ? 'border-[#ff2a85]/60 focus:border-[#ff2a85] focus:ring-[#ff2a85]/20'
                    : availability === 'available'
                      ? 'border-[#10e88a]/55 focus:border-[#10e88a] focus:ring-[#10e88a]/20'
                      : 'border-[#1f2e4f] focus:border-[#00f0ff] focus:ring-[#00f0ff]/25'
                }`}
              />
              <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2">
                {availability === 'checking' && (
                  <Loader2 className="h-4 w-4 animate-spin text-[#7ef9ff]" aria-hidden="true" />
                )}
                {availability === 'available' && (
                  <CheckCircle2 className="h-4 w-4 text-[#10e88a]" aria-hidden="true" />
                )}
                {(availability === 'taken' || availability === 'invalid') && (
                  <AlertCircle className="h-4 w-4 text-[#ff6ea8]" aria-hidden="true" />
                )}
              </span>
            </div>
            {availabilityMsg && (
              <p
                className={`mt-1.5 text-xs ${
                  availability === 'available'
                    ? 'text-[#10e88a]'
                    : availability === 'checking'
                      ? 'text-[#7c91ba]'
                      : 'text-[#ff78b4]'
                }`}
              >
                {availabilityMsg}
              </p>
            )}
          </div>

          {/* Password field */}
          <div>
            <label
              htmlFor="signup-password"
              className="mb-1.5 block text-xs font-medium text-[#b4c4e4]"
            >
              Password
            </label>
            <div className="relative">
              <Lock
                className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6f86b3]"
                aria-hidden="true"
              />
              <input
                id="signup-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="new-password"
                minLength={PASSWORD_MIN_LENGTH}
                required
                disabled={submitting}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) setError(null);
                }}
                placeholder="At least 6 characters"
                className="min-h-[46px] w-full rounded-lg border border-[#1f2e4f] bg-[#070b16] pl-10 pr-12 text-sm text-white placeholder-[#536891] transition-colors focus:border-[#00f0ff] focus:outline-none focus:ring-2 focus:ring-[#00f0ff]/25 disabled:opacity-60"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-1.5 top-1/2 inline-flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-md text-[#7c91ba] transition-colors hover:bg-[#131d36] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-[#ff2a85]/40 bg-[#ff2a85]/10 px-3.5 py-2.5 text-xs leading-relaxed text-[#ff9ec7]"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#ff4d94]" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || googleLoading || availability === 'checking'}
            className="neon-btn-primary mt-2 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-5 py-2.5 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c1222] disabled:cursor-not-allowed disabled:opacity-65 cursor-pointer"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Creating account…</span>
              </>
            ) : (
              <span>Sign Up</span>
            )}
          </button>
        </form>

        <p className="mt-6 border-t border-[#1a2540] pt-5 text-center text-sm text-[#8ea2c8]">
          Already have an account?{' '}
          <button
            type="button"
            onClick={onNavigateLogin}
            className="font-semibold text-[#7ef9ff] transition-colors hover:text-white focus-visible:outline-none focus-visible:underline cursor-pointer"
          >
            Login
          </button>
        </p>
      </div>
    </div>
  );
}
