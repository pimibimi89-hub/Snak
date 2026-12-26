import type { GameSettings, ScoreEntry } from '../types/game';

const STORAGE_KEYS = {
  highScore: 'neon_snake_high_score_v1',
  history: 'neon_snake_history_v1',
  settings: 'neon_snake_settings_v1',
} as const;

export const DEFAULT_SETTINGS: GameSettings = {
  muted: false,
  speed: 'arcade',
  wallMode: 'walls',
  showGrid: true,
  showTouchPad: true,
};

function canUseStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadHighScore(): number {
  if (!canUseStorage()) return 0;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.highScore);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): void {
  if (!canUseStorage()) return;
  try {
    const safe = Math.max(0, Math.floor(score));
    window.localStorage.setItem(STORAGE_KEYS.highScore, String(safe));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

export function loadScoreHistory(): ScoreEntry[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.history);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((item): item is ScoreEntry => {
        if (!item || typeof item !== 'object') return false;
        const entry = item as Record<string, unknown>;
        return (
          typeof entry.id === 'string' &&
          typeof entry.score === 'number' &&
          typeof entry.level === 'number' &&
          typeof entry.length === 'number' &&
          (entry.speed === 'chill' || entry.speed === 'arcade' || entry.speed === 'turbo') &&
          (entry.wallMode === 'walls' || entry.wallMode === 'wrap') &&
          typeof entry.playedAt === 'string'
        );
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  } catch {
    return [];
  }
}

export function recordScoreEntry(entry: Omit<ScoreEntry, 'id' | 'playedAt'>): ScoreEntry[] {
  const existing = loadScoreHistory();
  if (entry.score <= 0) return existing;

  const next: ScoreEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    playedAt: new Date().toISOString(),
  };

  const merged = [...existing, next]
    .sort((a, b) => b.score - a.score || b.level - a.level)
    .slice(0, 5);

  if (canUseStorage()) {
    try {
      window.localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(merged));
    } catch {
      // Ignore quota errors
    }
  }
  return merged;
}

export function clearScoreData(): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.removeItem(STORAGE_KEYS.highScore);
    window.localStorage.removeItem(STORAGE_KEYS.history);
  } catch {
    // Ignore storage errors
  }
}

export function loadSettings(): GameSettings {
  if (!canUseStorage()) return DEFAULT_SETTINGS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.settings);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return {
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_SETTINGS.muted,
      speed:
        parsed.speed === 'chill' || parsed.speed === 'arcade' || parsed.speed === 'turbo'
          ? parsed.speed
          : DEFAULT_SETTINGS.speed,
      wallMode:
        parsed.wallMode === 'walls' || parsed.wallMode === 'wrap'
          ? parsed.wallMode
          : DEFAULT_SETTINGS.wallMode,
      showGrid: typeof parsed.showGrid === 'boolean' ? parsed.showGrid : DEFAULT_SETTINGS.showGrid,
      showTouchPad:
        typeof parsed.showTouchPad === 'boolean'
          ? parsed.showTouchPad
          : DEFAULT_SETTINGS.showTouchPad,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: GameSettings): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}
