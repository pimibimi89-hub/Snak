import { Download, Share, X } from 'lucide-react';
import { useState } from 'react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-2 rounded-lg border border-[#00f0ff]/35 bg-[#00f0ff]/10 px-2.5 sm:px-3.5 py-2 text-sm font-medium text-[#7ef9ff] transition-colors duration-150 hover:border-[#00f0ff]/60 hover:bg-[#00f0ff]/18 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap shrink-0 cursor-pointer"
        aria-label="Install Neon Snake app"
        title="Install App"
      >
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="hidden md:inline">Install App</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-dialog-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="animate-overlay-in w-full max-w-sm rounded-2xl border border-[#1a2540] bg-[#0c1222] p-6 text-[#e8eefb] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <h2 id="install-dialog-title" className="text-lg font-semibold tracking-tight">
                {isIOS ? 'Add to Home Screen' : 'Install Neon Snake'}
              </h2>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-[#8ea2c8] transition-colors hover:bg-[#16213d] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {isIOS ? (
              <ol className="mt-4 space-y-3 text-sm leading-relaxed text-[#b4c4e4]">
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-[#00f0ff]">1.</span>
                  <span>
                    Tap the <Share className="mx-1 inline h-4 w-4 text-[#00f0ff]" aria-hidden="true" />
                    <strong className="text-white">Share</strong> button in Safari&apos;s toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-[#00f0ff]">2.</span>
                  <span>
                    Scroll down and choose <strong className="text-white">Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="mt-0.5 font-mono text-xs font-semibold text-[#00f0ff]">3.</span>
                  <span>
                    Tap <strong className="text-white">Add</strong> to launch Neon Snake fullscreen and offline.
                  </span>
                </li>
              </ol>
            ) : (
              <p className="mt-4 text-sm leading-relaxed text-[#b4c4e4]">
                Open your browser menu and select{' '}
                <strong className="text-white">Install app</strong> or{' '}
                <strong className="text-white">Add to Home Screen</strong> to play Neon Snake
                fullscreen and offline anytime.
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-6 inline-flex min-h-[44px] w-full items-center justify-center rounded-lg bg-[#00f0ff] px-4 py-2.5 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0c1222] cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
