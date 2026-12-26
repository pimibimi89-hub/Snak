import { Play, RotateCcw } from 'lucide-react';
import {
  SPEED_CONFIG,
  type HudSnapshot,
  type SpeedPreset,
  type WallMode,
} from '../types/game';

interface GameOverlayProps {
  hud: HudSnapshot;
  speed: SpeedPreset;
  wallMode: WallMode;
  onSelectSpeed: (speed: SpeedPreset) => void;
  onSelectWallMode: (mode: WallMode) => void;
  onPlay: () => void;
  onResume: () => void;
  onRestart: () => void;
}

const SPEED_OPTIONS: SpeedPreset[] = ['chill', 'arcade', 'turbo'];

export function GameOverlay({
  hud,
  speed,
  wallMode,
  onSelectSpeed,
  onSelectWallMode,
  onPlay,
  onResume,
  onRestart,
}: GameOverlayProps) {
  if (hud.status === 'PLAYING') {
    return null;
  }

  if (hud.status === 'READY') {
    return (
      <div className="animate-overlay-in absolute inset-0 z-10 flex flex-col items-center justify-center rounded-xl bg-[#060913]/78 p-5 text-center backdrop-blur-[3px] sm:p-8">
        <h1 className="neon-text-cyan text-balance text-3xl font-bold tracking-tight text-white sm:text-4xl">
          Neon Snake
        </h1>
        <p className="mt-2 max-w-xs text-sm leading-relaxed text-[#a8b9db]">
          Collect glowing orbs to grow and level up. Grab amber cores before they fade for bonus
          points.
        </p>

        <div className="mt-5 w-full max-w-xs space-y-3">
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0d1528] p-1">
            {SPEED_OPTIONS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => onSelectSpeed(option)}
                className={`min-h-[36px] rounded-md px-2 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer ${
                  speed === option
                    ? 'bg-[#1a2848] text-[#7ef9ff]'
                    : 'text-[#8ea2c8] hover:text-white'
                }`}
              >
                {SPEED_CONFIG[option].label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0d1528] p-1">
            <button
              type="button"
              onClick={() => onSelectWallMode('walls')}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer ${
                wallMode === 'walls'
                  ? 'bg-[#1a2848] text-[#7ef9ff]'
                  : 'text-[#8ea2c8] hover:text-white'
              }`}
            >
              Solid Walls
            </button>
            <button
              type="button"
              onClick={() => onSelectWallMode('wrap')}
              className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer ${
                wallMode === 'wrap'
                  ? 'bg-[#1a2848] text-[#7ef9ff]'
                  : 'text-[#8ea2c8] hover:text-white'
              }`}
            >
              Wrap Edges
            </button>
          </div>
        </div>

        <button
          type="button"
          onClick={onPlay}
          className="neon-btn-primary mt-6 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-8 py-2.5 text-sm font-semibold text-[#060913] transition-colors duration-150 hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#060913] whitespace-nowrap cursor-pointer"
        >
          <Play className="h-4 w-4 fill-current" aria-hidden="true" />
          <span>Play</span>
        </button>

        <p className="mt-4 text-xs text-[#7387b0]">
          Swipe, tap arrows, or press Arrow / WASD keys
        </p>
      </div>
    );
  }

  if (hud.status === 'PAUSED') {
    return (
      <div className="animate-overlay-in absolute inset-0 z-10 flex flex-col items-center justify-center rounded-xl bg-[#060913]/78 p-6 text-center backdrop-blur-[3px]">
        <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Paused</h2>
        <p className="mt-2 font-mono text-sm tabular-nums text-[#9fb2d6]">
          Score {hud.score} · Level {hud.level}
        </p>
        <div className="mt-6 flex items-center gap-3">
          <button
            type="button"
            onClick={onResume}
            className="neon-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-6 py-2.5 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer"
          >
            <Play className="h-4 w-4 fill-current" aria-hidden="true" />
            <span>Resume</span>
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#243456] bg-[#0d1528] px-5 py-2.5 text-sm font-medium text-[#d4e1f7] transition-colors hover:border-[#374f82] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            <span>Restart</span>
          </button>
        </div>
      </div>
    );
  }

  // GAME_OVER
  return (
    <div className="animate-overlay-in absolute inset-0 z-10 flex flex-col items-center justify-center rounded-xl bg-[#060913]/82 p-6 text-center backdrop-blur-[3px]">
      <h2 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">Game Over</h2>
      <p className="mt-1.5 text-sm text-[#9fb2d6]">
        {hud.deathReason === 'wall' ? 'Hit the wall' : 'Ran into your tail'}
        {hud.isNewBest && hud.score > 0 ? ' · New high score' : ''}
      </p>

      <div className="mt-5 font-mono text-5xl font-bold tabular-nums text-[#7ef9ff] neon-text-cyan">
        {hud.score}
      </div>

      <div className="mt-4 flex items-center gap-3 text-xs font-mono tabular-nums text-[#8ea2c8]">
        <span>Best {hud.highScore}</span>
        <span aria-hidden="true">·</span>
        <span>Level {hud.level}</span>
        <span aria-hidden="true">·</span>
        <span>Length {hud.length}</span>
      </div>

      <button
        type="button"
        onClick={onRestart}
        className="neon-btn-primary mt-6 inline-flex min-h-[46px] items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-8 py-2.5 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#060913] whitespace-nowrap cursor-pointer"
      >
        <RotateCcw className="h-4 w-4" aria-hidden="true" />
        <span>Play Again</span>
      </button>
    </div>
  );
}
