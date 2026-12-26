export const NAME_MIN_LENGTH = 1;
export const NAME_MAX_LENGTH = 60;
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;
export const USERNAME_PATTERN = /^[a-zA-Z0-9_]+$/;
export const USERNAME_LOWER_PATTERN = /^[a-z0-9_]+$/;
export const BIO_MAX_LENGTH = 140;
export const PASSWORD_MIN_LENGTH = 6;
export const PASSWORD_MAX_LENGTH = 128;
export const PLAYER_ID_PATTERN = /^NS-[A-Z0-9]{8}$/;

const SYNTHETIC_EMAIL_DOMAIN = 'users.neonsnake.app';

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function usernameToAuthEmail(username: string): string {
  return `${normalizeUsername(username)}@${SYNTHETIC_EMAIL_DOMAIN}`;
}

export function validateName(name: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < NAME_MIN_LENGTH) {
    return 'Please enter your name.';
  }
  if (trimmed.length > NAME_MAX_LENGTH) {
    return `Name must be ${NAME_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

export function validateUsername(username: string): string | null {
  const trimmed = username.trim();
  if (trimmed.length < USERNAME_MIN_LENGTH) {
    return `Username must be at least ${USERNAME_MIN_LENGTH} characters.`;
  }
  if (trimmed.length > USERNAME_MAX_LENGTH) {
    return `Username must be ${USERNAME_MAX_LENGTH} characters or fewer.`;
  }
  if (!USERNAME_PATTERN.test(trimmed)) {
    return 'Username can only use letters, numbers, and underscores.';
  }
  return null;
}

export function validatePassword(password: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters.`;
  }
  if (password.length > PASSWORD_MAX_LENGTH) {
    return `Password must be ${PASSWORD_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

export function validateBio(bio: string): string | null {
  if (bio.trim().length > BIO_MAX_LENGTH) {
    return `Bio must be ${BIO_MAX_LENGTH} characters or fewer.`;
  }
  return null;
}

export function generatePlayerId(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(8);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < bytes.length; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `NS-${code}`;
}

export function buildUsernameCandidate(displayName: string | null, email: string | null): string {
  const source = displayName?.trim() || email?.split('@')[0] || 'player';
  let cleaned = source
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/_{2,}/g, '_');

  if (cleaned.length < USERNAME_MIN_LENGTH) {
    cleaned = `player_${cleaned}`.replace(/_+$/g, '');
  }
  if (cleaned.length > USERNAME_MAX_LENGTH) {
    cleaned = cleaned.slice(0, USERNAME_MAX_LENGTH).replace(/_+$/g, '');
  }
  if (cleaned.length < USERNAME_MIN_LENGTH) {
    return 'neon_player';
  }
  return cleaned;
}

export function mapAuthError(error: unknown, context: 'login' | 'signup' | 'profile'): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before completing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Pop-up was blocked by your browser. Please allow pop-ups and try again.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Sign-in was cancelled. Please try again.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'An account already exists with this credential using another sign-in method.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not authorized for Google Sign-In in Firebase Console. Please add it under Authentication → Settings → Authorized domains.';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'Username/Password sign-in is not enabled yet in Firebase Console. Please enable Email/Password under Authentication → Sign-in method.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return context === 'login'
      ? 'Invalid username or password. Please try again.'
      : 'Authentication failed. Please check your details.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'That username is already taken. Please choose another one.';
  }
  if (code === 'auth/weak-password') {
    return 'Password is too weak. Use at least 6 characters.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error. Please check your internet connection and try again.';
  }
  if (code === 'auth/user-disabled') {
    return 'This account has been disabled.';
  }

  const message = error instanceof Error ? error.message : '';
  if (message.includes('already taken')) {
    return 'That username is already taken. Please choose another one.';
  }
  if (message.includes('Missing or insufficient permissions') || message.includes('PERMISSION_DENIED')) {
    return 'Permission denied while accessing account data. Please try again.';
  }
  if (message.includes('client is offline')) {
    return 'You appear to be offline. Reconnect to the internet to continue.';
  }

  // Never expose internal synthetic email strings
  if (message && !message.includes(SYNTHETIC_EMAIL_DOMAIN) && !message.startsWith('{')) {
    return message;
  }

  if (context === 'login') return 'Unable to sign in right now. Please try again.';
  if (context === 'signup') return 'Unable to create your account right now. Please try again.';
  return 'Unable to update your profile right now. Please try again.';
}
