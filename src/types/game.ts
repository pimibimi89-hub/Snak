export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type GameStatus = 'READY' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type SpeedPreset = 'chill' | 'arcade' | 'turbo';

export type WallMode = 'walls' | 'wrap';

export interface GridPoint {
  x: number;
  y: number;
}

export interface BonusFood extends GridPoint {
  spawnedAt: number;
  expiresAt: number;
  durationMs: number;
  points: number;
}

export interface ScoreEntry {
  id: string;
  score: number;
  level: number;
  length: number;
  speed: SpeedPreset;
  wallMode: WallMode;
  playedAt: string;
}

export interface GameSettings {
  muted: boolean;
  speed: SpeedPreset;
  wallMode: WallMode;
  showGrid: boolean;
  showTouchPad: boolean;
}

export interface HudSnapshot {
  status: GameStatus;
  score: number;
  highScore: number;
  isNewBest: boolean;
  level: number;
  foodsInLevel: number;
  foodsPerLevel: number;
  length: number;
  combo: number;
  tickMs: number;
  deathReason: 'wall' | 'self' | null;
  levelUpFlash: number;
  bonusActive: boolean;
}

export const GRID_SIZE = 20;
export const FOODS_PER_LEVEL = 5;

export const SPEED_CONFIG: Record<
  SpeedPreset,
  { label: string; baseMs: number; stepMs: number; minMs: number; scoreMultiplier: number }
> = {
  chill: {
    label: 'Chill',
    baseMs: 175,
    stepMs: 9,
    minMs: 78,
    scoreMultiplier: 1,
  },
  arcade: {
    label: 'Arcade',
    baseMs: 138,
    stepMs: 8,
    minMs: 58,
    scoreMultiplier: 1.5,
  },
  turbo: {
    label: 'Turbo',
    baseMs: 98,
    stepMs: 6,
    minMs: 44,
    scoreMultiplier: 2,
  },
};

export const OPPOSITE_DIRECTION: Record<Direction, Direction> = {
  UP: 'DOWN',
  DOWN: 'UP',
  LEFT: 'RIGHT',
  RIGHT: 'LEFT',
};

export const DIRECTION_VECTOR: Record<Direction, GridPoint> = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};
