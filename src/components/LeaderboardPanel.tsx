import { useState } from 'react';
import { SPEED_CONFIG, type ScoreEntry } from '../types/game';

interface LeaderboardPanelProps {
  entries: ScoreEntry[];
  onClear: () => void;
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

export function LeaderboardPanel({ entries, onClear }: LeaderboardPanelProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <section aria-labelledby="best-runs-heading" className="border-t border-[#1a2540] pt-5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="best-runs-heading" className="text-sm font-semibold text-[#dce6fa]">
          Best Runs
        </h2>
        {entries.length > 0 && !confirming && (
          <button
            type="button"
            onClick={() => setConfirming(true)}
            className="text-xs font-medium text-[#7387b0] transition-colors hover:text-[#ff78b4] focus-visible:outline-none focus-visible:underline whitespace-nowrap cursor-pointer"
          >
            Clear
          </button>
        )}
        {confirming && (
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => {
                onClear();
                setConfirming(false);
              }}
              className="font-semibold text-[#ff6ea8] hover:text-[#ff9ec7] cursor-pointer"
            >
              Confirm
            </button>
            <span className="text-[#4a5e85]" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="text-[#8ea2c8] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <p className="mt-3 text-xs leading-relaxed text-[#7387b0]">
          Your top 5 local scores save automatically on this device.
        </p>
      ) : (
        <ol className="mt-3 divide-y divide-[#141e35]">
          {entries.map((entry, idx) => (
            <li
              key={entry.id}
              className="flex items-baseline justify-between gap-3 py-2 text-xs"
            >
              <div className="flex min-w-0 items-baseline gap-2.5">
                <span className="w-4 font-mono tabular-nums text-[#6378a2]">{idx + 1}.</span>
                <span className="font-mono text-sm font-semibold tabular-nums text-[#e8eefb]">
                  {entry.score}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[#7387b0] whitespace-nowrap">
                <span className="font-mono tabular-nums">Lv {entry.level}</span>
                <span aria-hidden="true">·</span>
                <span>{SPEED_CONFIG[entry.speed].label}</span>
                <span aria-hidden="true">·</span>
                <span>{formatDate(entry.playedAt)}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
