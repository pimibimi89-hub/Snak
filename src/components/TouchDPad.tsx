import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Pause, Play } from 'lucide-react';
import type { Direction, GameStatus } from '../types/game';

interface TouchDPadProps {
  status: GameStatus;
  onDirection: (direction: Direction) => void;
  onTogglePauseOrPlay: () => void;
}

export function TouchDPad({ status, onDirection, onTogglePauseOrPlay }: TouchDPadProps) {
  const padClass =
    'inline-flex h-14 w-14 sm:h-[60px] sm:w-[60px] items-center justify-center rounded-xl border border-[#1f2e4f] bg-[#0e162a] text-[#c7d6f2] transition-all duration-100 select-none touch-none hover:border-[#00f0ff]/45 hover:text-[#7ef9ff] active:scale-95 active:border-[#00f0ff] active:bg-[#00f0ff]/20 active:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] cursor-pointer';

  const centerLabel =
    status === 'PLAYING' ? 'Pause game' : status === 'PAUSED' ? 'Resume game' : 'Start game';

  const handleDir = (dir: Direction) => (e: React.PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    onDirection(dir);
  };

  return (
    <div
      className="mx-auto grid w-fit grid-cols-3 grid-rows-3 gap-2 select-none"
      aria-label="Directional touch controls"
    >
      <div />
      <button
        type="button"
        onPointerDown={handleDir('UP')}
        className={padClass}
        aria-label="Move up"
      >
        <ArrowUp className="h-6 w-6" aria-hidden="true" />
      </button>
      <div />

      <button
        type="button"
        onPointerDown={handleDir('LEFT')}
        className={padClass}
        aria-label="Move left"
      >
        <ArrowLeft className="h-6 w-6" aria-hidden="true" />
      </button>

      <button
        type="button"
        onClick={onTogglePauseOrPlay}
        className="inline-flex h-14 w-14 sm:h-[60px] sm:w-[60px] items-center justify-center rounded-xl border border-[#00f0ff]/35 bg-[#00f0ff]/12 text-[#7ef9ff] transition-all duration-100 select-none hover:bg-[#00f0ff]/22 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] cursor-pointer"
        aria-label={centerLabel}
      >
        {status === 'PLAYING' ? (
          <Pause className="h-5 w-5" aria-hidden="true" />
        ) : (
          <Play className="h-5 w-5 ml-0.5" aria-hidden="true" />
        )}
      </button>

      <button
        type="button"
        onPointerDown={handleDir('RIGHT')}
        className={padClass}
        aria-label="Move right"
      >
        <ArrowRight className="h-6 w-6" aria-hidden="true" />
      </button>

      <div />
      <button
        type="button"
        onPointerDown={handleDir('DOWN')}
        className={padClass}
        aria-label="Move down"
      >
        <ArrowDown className="h-6 w-6" aria-hidden="true" />
      </button>
      <div />
    </div>
  );
}
