import {
  Grid,
  Loader2,
  LogOut,
  Megaphone,
  Pause,
  Play,
  RotateCcw,
  Shield,
  Smartphone,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminPanel } from './components/AdminPanel';
import { GameOverlay } from './components/GameOverlay';
import { LeaderboardPanel } from './components/LeaderboardPanel';
import { LoginPage } from './components/LoginPage';
import { OfflineBanner } from './components/OfflineBanner';
import { ProfilePage } from './components/ProfilePage';
import { PWAInstallButton } from './components/PWAInstallButton';
import { SignUpPage } from './components/SignUpPage';
import { TouchDPad } from './components/TouchDPad';
import { useAuth } from './context/AuthContext';
import { listActiveAnnouncements, type Announcement } from './lib/adminService';
import { soundEngine } from './lib/audio';
import { NeonSnakeEngine } from './lib/snakeEngine';
import {
  clearScoreData,
  loadHighScore,
  loadScoreHistory,
  loadSettings,
  recordScoreEntry,
  saveHighScore,
  saveSettings,
} from './lib/storage';
import {
  FOODS_PER_LEVEL,
  SPEED_CONFIG,
  type Direction,
  type GameSettings,
  type HudSnapshot,
  type ScoreEntry,
  type SpeedPreset,
  type WallMode,
} from './types/game';

type AppRoute = 'home' | 'login' | 'signup' | 'profile' | 'admin';

function parseRouteFromHash(): AppRoute {
  if (typeof window === 'undefined') return 'home';
  const hash = window.location.hash.replace(/^#\/?/, '').toLowerCase();
  if (hash === 'login') return 'login';
  if (hash === 'signup' || hash === 'register') return 'signup';
  if (hash === 'profile') return 'profile';
  if (hash === 'admin') return 'admin';
  return 'home';
}

const INITIAL_HUD: HudSnapshot = {
  status: 'READY',
  score: 0,
  highScore: 0,
  isNewBest: false,
  level: 1,
  foodsInLevel: 0,
  foodsPerLevel: FOODS_PER_LEVEL,
  length: 4,
  combo: 0,
  tickMs: SPEED_CONFIG.arcade.baseMs,
  deathReason: null,
  levelUpFlash: 0,
  bonusActive: false,
};

export default function App() {
  const { user, profile, isAdmin, authReady, logout, syncBestScore } = useAuth();

  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromHash());
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [headerLoggingOut, setHeaderLoggingOut] = useState(false);
  const [activeAnnouncement, setActiveAnnouncement] = useState<Announcement | null>(null);
  const [dismissedAnnId, setDismissedAnnId] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<NeonSnakeEngine | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);
  const syncBestScoreRef = useRef(syncBestScore);
  syncBestScoreRef.current = syncBestScore;

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [history, setHistory] = useState<ScoreEntry[]>(() => loadScoreHistory());
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    highScore: loadHighScore(),
    tickMs: SPEED_CONFIG[loadSettings().speed].baseMs,
  }));

  const navigate = useCallback((target: AppRoute, notice: string | null = null) => {
    setLoginNotice(notice);
    setRoute(target);
    const nextHash = target === 'home' ? '#/' : `#/${target}`;
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    }
    if (target !== 'home') {
      engineRef.current?.pauseGame();
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  // Listen to browser back/forward hash navigation
  useEffect(() => {
    const onHashChange = () => {
      const next = parseRouteFromHash();
      setRoute(next);
      if (next !== 'home') {
        engineRef.current?.pauseGame();
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Protect private profile & admin routes once Firebase auth state finishes loading
  useEffect(() => {
    if (!authReady) return;
    if (route === 'profile' && !user) {
      navigate('login', 'Please log in to view your profile.');
    } else if (route === 'admin' && !user) {
      navigate('login', 'Please sign in with an admin account to access the Admin Panel.');
    }
  }, [authReady, route, user, navigate]);

  // Fetch latest active announcement whenever returning to the game board
  useEffect(() => {
    if (route !== 'home') return;
    let cancelled = false;
    void listActiveAnnouncements().then((list) => {
      if (cancelled) return;
      setActiveAnnouncement(list[0] ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [route]);

  // Sync cloud bestScore down into HUD & engine when profile loads
  useEffect(() => {
    if (profile && profile.bestScore > hud.highScore) {
      saveHighScore(profile.bestScore);
      engineRef.current?.configure({ highScore: profile.bestScore });
      setHud((prev) => ({
        ...prev,
        highScore: Math.max(prev.highScore, profile.bestScore),
      }));
    }
  }, [profile, hud.highScore]);

  // Keep audio engine synced with mute preference
  useEffect(() => {
    soundEngine.setMuted(settings.muted);
    saveSettings(settings);
  }, [settings]);

  // Initialize decoupled Canvas2D engine whenever the game view mounts
  useEffect(() => {
    if (route !== 'home') return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const initialHighScore = loadHighScore();
    const engine = new NeonSnakeEngine(canvas, initialHighScore, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onGameOver: (result) => {
        if (result.score > loadHighScore() || result.isNewBest) {
          saveHighScore(result.score);
        }
        if (result.score > 0) {
          const updated = recordScoreEntry({
            score: result.score,
            level: result.level,
            length: result.length,
            speed: result.speed,
            wallMode: result.wallMode,
          });
          setHistory(updated);
          void syncBestScoreRef.current(result.score);
        }
      },
    });

    const initialSettings = loadSettings();
    engine.configure({
      speed: initialSettings.speed,
      wallMode: initialSettings.wallMode,
      showGrid: initialSettings.showGrid,
      highScore: initialHighScore,
    });
    engine.startLoop();
    engineRef.current = engine;

    const observer = new ResizeObserver(() => {
      engine.resize();
    });
    if (canvas.parentElement) {
      observer.observe(canvas.parentElement);
    }

    const handleVisibilityChange = () => {
      if (document.hidden) {
        engine.pauseGame();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      engine.stopLoop();
      engineRef.current = null;
    };
  }, [route]);

  // Sync settings changes into the engine
  useEffect(() => {
    engineRef.current?.configure({
      speed: settings.speed,
      wallMode: settings.wallMode,
      showGrid: settings.showGrid,
    });
  }, [settings.speed, settings.wallMode, settings.showGrid]);

  const handlePlay = useCallback(() => {
    engineRef.current?.startGame();
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pauseGame();
  }, []);

  const handleResume = useCallback(() => {
    engineRef.current?.resumeGame();
  }, []);

  const handleRestart = useCallback(() => {
    engineRef.current?.restartGame();
  }, []);

  const handleDirection = useCallback((direction: Direction) => {
    engineRef.current?.queueDirection(direction);
  }, []);

  const handleTogglePauseOrPlay = useCallback(() => {
    if (hud.status === 'READY') {
      handlePlay();
    } else if (hud.status === 'PLAYING') {
      handlePause();
    } else if (hud.status === 'PAUSED') {
      handleResume();
    } else {
      handleRestart();
    }
  }, [hud.status, handlePlay, handlePause, handleResume, handleRestart]);

  const handleToggleMute = useCallback(() => {
    setSettings((prev) => {
      const nextMuted = !prev.muted;
      if (!nextMuted) {
        soundEngine.setMuted(false);
        soundEngine.unlock();
        soundEngine.playTurn();
      }
      return { ...prev, muted: nextMuted };
    });
  }, []);

  const handleSelectSpeed = useCallback((speed: SpeedPreset) => {
    setSettings((prev) => ({ ...prev, speed }));
  }, []);

  const handleSelectWallMode = useCallback((wallMode: WallMode) => {
    setSettings((prev) => ({ ...prev, wallMode }));
  }, []);

  const handleToggleGrid = useCallback(() => {
    setSettings((prev) => ({ ...prev, showGrid: !prev.showGrid }));
  }, []);

  const handleToggleTouchPad = useCallback(() => {
    setSettings((prev) => ({ ...prev, showTouchPad: !prev.showTouchPad }));
  }, []);

  const handleClearScores = useCallback(() => {
    clearScoreData();
    setHistory([]);
    engineRef.current?.configure({ highScore: 0 });
    setHud((prev) => ({ ...prev, highScore: 0, isNewBest: false }));
  }, []);

  const handleHeaderLogout = useCallback(async () => {
    setHeaderLoggingOut(true);
    try {
      await logout();
      navigate('login', 'You have been logged out.');
    } finally {
      setHeaderLoggingOut(false);
    }
  }, [logout, navigate]);

  // Keyboard controls active only while on the game board
  useEffect(() => {
    if (route !== 'home') return;

    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === 'arrowup' || key === 'w') {
        e.preventDefault();
        engineRef.current?.queueDirection('UP');
      } else if (key === 'arrowdown' || key === 's') {
        e.preventDefault();
        engineRef.current?.queueDirection('DOWN');
      } else if (key === 'arrowleft' || key === 'a') {
        e.preventDefault();
        engineRef.current?.queueDirection('LEFT');
      } else if (key === 'arrowright' || key === 'd') {
        e.preventDefault();
        engineRef.current?.queueDirection('RIGHT');
      } else if (key === ' ' || key === 'p') {
        e.preventDefault();
        handleTogglePauseOrPlay();
      } else if (key === 'r') {
        e.preventDefault();
        handleRestart();
      } else if (key === 'm') {
        e.preventDefault();
        handleToggleMute();
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [route, handleTogglePauseOrPlay, handleRestart, handleToggleMute]);

  // Direct touch swipe controls across the game board
  const onTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (!t) return;
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const onTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!swipeStartRef.current) return;
    const t = e.touches[0];
    if (!t) return;

    const dx = t.clientX - swipeStartRef.current.x;
    const dy = t.clientY - swipeStartRef.current.y;
    const threshold = 20;

    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) {
      return;
    }

    if (Math.abs(dx) > Math.abs(dy)) {
      engineRef.current?.queueDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      engineRef.current?.queueDirection(dy > 0 ? 'DOWN' : 'UP');
    }
    swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const onTouchEnd = () => {
    swipeStartRef.current = null;
  };

  const levelPct = Math.min(100, Math.round((hud.foodsInLevel / hud.foodsPerLevel) * 100));
  const accountLabel = profile?.name?.split(' ')[0] || profile?.username || 'Profile';

  return (
    <div className="arcade-backdrop flex min-h-[100dvh] flex-col text-[#e8eefb]">
      {/* Compact single-row top bar */}
      <header className="pt-safe mx-auto flex w-full max-w-5xl items-center justify-between gap-2 border-b border-[#162039] px-3 py-3 sm:gap-3 sm:px-6">
        <a
          href="#/"
          onClick={(e) => {
            e.preventDefault();
            navigate('home');
          }}
          className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] rounded-md sm:text-lg"
        >
          <img
            src="./icon.svg"
            alt=""
            className="h-7 w-7 rounded-md shrink-0"
            width={28}
            height={28}
          />
          <span>Neon Snake</span>
        </a>

        <div className="flex items-center gap-1.5 shrink-0 sm:gap-2">
          <button
            type="button"
            onClick={handleToggleMute}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#1f2e4f] bg-[#0c1222] px-2.5 sm:px-3 py-2 text-sm font-medium text-[#b4c4e4] transition-colors hover:border-[#324a7c] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer"
            aria-label={settings.muted ? 'Unmute sound effects' : 'Mute sound effects'}
            aria-pressed={settings.muted}
            title={settings.muted ? 'Unmute' : 'Mute'}
          >
            {settings.muted ? (
              <VolumeX className="h-4 w-4 text-[#ff78b4]" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4 text-[#00f0ff]" aria-hidden="true" />
            )}
            <span className="hidden lg:inline">{settings.muted ? 'Muted' : 'Sound'}</span>
          </button>

          <PWAInstallButton />

          {!authReady ? (
            <div
              className="inline-flex h-[40px] w-[40px] items-center justify-center rounded-lg border border-[#1f2e4f] bg-[#0c1222]"
              aria-label="Checking session"
            >
              <Loader2 className="h-4 w-4 animate-spin text-[#7ef9ff]" aria-hidden="true" />
            </div>
          ) : user ? (
            <>
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => navigate('admin')}
                  className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap shrink-0 cursor-pointer ${
                    route === 'admin'
                      ? 'border-[#00f0ff] bg-[#00f0ff]/22 text-white'
                      : 'border-[#00f0ff]/55 bg-[#00f0ff]/14 text-[#7ef9ff] hover:border-[#00f0ff] hover:bg-[#00f0ff]/24'
                  }`}
                  aria-label="Open Admin Panel"
                  title="Admin Panel"
                >
                  <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>Admin</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => navigate('profile')}
                className={`inline-flex min-h-[40px] items-center gap-1.5 sm:gap-2 rounded-lg border px-2.5 sm:px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap shrink-0 cursor-pointer ${
                  route === 'profile'
                    ? 'border-[#00f0ff]/60 bg-[#00f0ff]/16 text-white'
                    : 'border-[#1f2e4f] bg-[#0c1222] text-[#d4e1f7] hover:border-[#00f0ff]/45 hover:text-white'
                }`}
                aria-label="Open profile"
              >
                <User className="h-4 w-4 text-[#00f0ff] shrink-0" aria-hidden="true" />
                <span className="hidden sm:inline max-w-[120px] truncate">{accountLabel}</span>
              </button>
              <button
                type="button"
                disabled={headerLoggingOut}
                onClick={handleHeaderLogout}
                className="hidden sm:inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#1f2e4f] bg-[#0c1222] px-3 py-2 text-sm font-medium text-[#b4c4e4] transition-colors hover:border-[#ff2a85]/50 hover:text-[#ff9ec7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
                aria-label="Logout"
              >
                {headerLoggingOut ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Logout</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => navigate('login')}
                className={`inline-flex min-h-[40px] items-center justify-center rounded-lg px-2.5 sm:px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap shrink-0 cursor-pointer ${
                  route === 'login'
                    ? 'text-[#7ef9ff]'
                    : 'text-[#c7d6f2] hover:text-white'
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => navigate('signup')}
                className="hidden sm:inline-flex min-h-[40px] items-center justify-center rounded-lg bg-[#00f0ff] px-3.5 py-2 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Up
              </button>
            </>
          )}
        </div>
      </header>

      {/* Route Views */}
      {route === 'login' && (
        <LoginPage
          notice={loginNotice}
          onSuccess={() => navigate('home')}
          onNavigateSignUp={() => navigate('signup')}
          onNavigateHome={() => navigate('home')}
        />
      )}

      {route === 'signup' && (
        <SignUpPage
          onSuccess={() => navigate('home')}
          onNavigateLogin={() => navigate('login')}
          onNavigateHome={() => navigate('home')}
        />
      )}

      {route === 'profile' && (
        !authReady ? (
          <div className="mx-auto flex flex-1 flex-col items-center justify-center p-8">
            <Loader2 className="h-7 w-7 animate-spin text-[#00f0ff]" aria-hidden="true" />
            <p className="mt-3 text-sm text-[#8ea2c8]">Verifying session…</p>
          </div>
        ) : user ? (
          <ProfilePage
            onNavigateHome={() => navigate('home')}
            onNavigateAdmin={() => navigate('admin')}
            onLoggedOut={() => navigate('login', 'You have been logged out.')}
          />
        ) : null
      )}

      {route === 'admin' && (
        !authReady ? (
          <div className="mx-auto flex flex-1 flex-col items-center justify-center p-8">
            <Loader2 className="h-7 w-7 animate-spin text-[#00f0ff]" aria-hidden="true" />
            <p className="mt-3 text-sm text-[#8ea2c8]">Checking admin access…</p>
          </div>
        ) : user && isAdmin ? (
          <AdminPanel onNavigateHome={() => navigate('home')} />
        ) : user ? (
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-12 text-center">
            <div className="w-full rounded-2xl border border-[#ff2a85]/35 bg-[#0c1222] p-8 shadow-2xl">
              <Shield className="mx-auto h-10 w-10 text-[#ff6ea8]" aria-hidden="true" />
              <h1 className="mt-4 text-xl font-bold text-white">Access Denied</h1>
              <p className="mt-2 text-sm text-[#a8b9db]">
                This area is restricted to verified administrators only.
              </p>
              <button
                type="button"
                onClick={() => navigate('home')}
                className="neon-btn-primary mt-6 inline-flex min-h-[44px] items-center justify-center rounded-lg bg-[#00f0ff] px-6 py-2.5 text-sm font-semibold text-[#060913] hover:bg-[#5ceeff] cursor-pointer"
              >
                Back to Game
              </button>
            </div>
          </div>
        ) : null
      )}

      {/* Home Route: Existing Neon Snake Arcade Game */}
      {route === 'home' && (
        <>
          {activeAnnouncement && activeAnnouncement.id !== dismissedAnnId && (
            <div className="mx-auto mt-3 w-full max-w-5xl px-4 sm:px-6">
              <div
                role="status"
                className="flex items-start justify-between gap-3 rounded-xl border border-[#00f0ff]/30 bg-[#0c1222]/90 px-4 py-3 text-sm"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <Megaphone className="mt-0.5 h-4 w-4 shrink-0 text-[#00f0ff]" aria-hidden="true" />
                  <div className="min-w-0">
                    <span className="font-semibold text-white">{activeAnnouncement.title}</span>
                    <span className="mx-2 text-[#4a5e85]" aria-hidden="true">·</span>
                    <span className="text-[#b4c4e4]">{activeAnnouncement.message}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDismissedAnnId(activeAnnouncement.id)}
                  aria-label="Dismiss announcement"
                  className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-[#7c91ba] hover:bg-[#1a2848] hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-5 px-4 py-4 sm:px-6 sm:py-6 lg:grid lg:grid-cols-[minmax(0,560px)_minmax(260px,1fr)] lg:items-start lg:justify-center lg:gap-10">
          {/* Mobile compact unboxed HUD strip */}
          <div className="grid grid-cols-3 gap-2 border-b border-[#162039] pb-3 lg:hidden">
            <div>
              <div className="text-xs text-[#7c91ba]">Score</div>
              <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-[#7ef9ff]">
                {hud.score}
              </div>
            </div>
            <div className="text-center">
              <div className="text-xs text-[#7c91ba]">High Score</div>
              <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-white">
                {hud.highScore}
              </div>
            </div>
            <div className="text-right">
              <div className="text-xs text-[#7c91ba]">Level</div>
              <div className="mt-0.5 font-mono text-2xl font-bold tabular-nums text-[#10e88a]">
                {hud.level}
              </div>
            </div>
          </div>

          {/* Dominant game arena canvas */}
          <section aria-label="Snake game board" className="mx-auto w-full max-w-[560px]">
            <div
              ref={arenaRef}
              onTouchStart={onTouchStart}
              onTouchMove={onTouchMove}
              onTouchEnd={onTouchEnd}
              className={`relative aspect-square w-full overflow-hidden rounded-xl touch-none select-none transition-shadow duration-200 ${
                hud.status === 'GAME_OVER' ? 'canvas-frame-gameover' : 'canvas-frame'
              }`}
            >
              <canvas
                ref={canvasRef}
                className="block h-full w-full"
                aria-label="Neon Snake playable canvas"
              />
              <GameOverlay
                hud={hud}
                speed={settings.speed}
                wallMode={settings.wallMode}
                onSelectSpeed={handleSelectSpeed}
                onSelectWallMode={handleSelectWallMode}
                onPlay={handlePlay}
                onResume={handleResume}
                onRestart={handleRestart}
              />
            </div>

            {/* Mobile progress hairline + action row */}
            <div className="mt-3 flex items-center gap-3 lg:hidden">
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-[#131d36]">
                <div
                  className="h-full rounded-full bg-[#10e88a] transition-all duration-200"
                  style={{ width: `${levelPct}%` }}
                />
              </div>
              <span className="font-mono text-xs tabular-nums text-[#7c91ba] whitespace-nowrap">
                {hud.foodsInLevel}/{hud.foodsPerLevel} to Lv {hud.level + 1}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 lg:hidden">
              {hud.status === 'PLAYING' ? (
                <button
                  type="button"
                  onClick={handlePause}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#243456] bg-[#0e162a] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#162341] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer"
                >
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  <span>Pause</span>
                </button>
              ) : hud.status === 'PAUSED' ? (
                <button
                  type="button"
                  onClick={handleResume}
                  className="neon-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-4 py-2 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePlay}
                  className="neon-btn-primary inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-4 py-2 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Play</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-[#1f2e4f] bg-[#0c1222] px-4 py-2 text-sm font-medium text-[#d4e1f7] transition-colors hover:border-[#324a7c] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Restart</span>
              </button>
            </div>

            {/* Mobile ergonomic touch D-Pad */}
            {settings.showTouchPad && (
              <div className="mt-5 pb-safe lg:hidden">
                <TouchDPad
                  status={hud.status}
                  onDirection={handleDirection}
                  onTogglePauseOrPlay={handleTogglePauseOrPlay}
                />
              </div>
            )}
          </section>

          {/* Side HUD, Controls & Local Leaderboard */}
          <aside className="flex w-full flex-col gap-6">
            {/* Desktop metrics */}
            <div className="hidden lg:block">
              <div className="flex items-baseline justify-between gap-4 border-b border-[#1a2540] pb-4">
                <div>
                  <div className="text-xs font-medium text-[#7c91ba]">Score</div>
                  <div className="neon-text-cyan mt-1 font-mono text-4xl font-bold tabular-nums text-[#7ef9ff]">
                    {hud.score}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-medium text-[#7c91ba]">High Score</div>
                  <div className="mt-1 font-mono text-2xl font-bold tabular-nums text-white">
                    {hud.highScore}
                  </div>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-4">
                <div>
                  <div className="text-xs text-[#7c91ba]">Level</div>
                  <div className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-[#10e88a]">
                    {hud.level}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#7c91ba]">Length</div>
                  <div className="mt-0.5 font-mono text-2xl font-semibold tabular-nums text-[#dce6fa]">
                    {hud.length}
                  </div>
                </div>
              </div>

              <div className="mt-4">
                <div className="flex items-center justify-between text-xs text-[#7c91ba]">
                  <span>Next level</span>
                  <span className="font-mono tabular-nums">
                    {hud.foodsInLevel}/{hud.foodsPerLevel} orbs
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#131d36]">
                  <div
                    className="h-full rounded-full bg-[#10e88a] transition-all duration-200"
                    style={{ width: `${levelPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Desktop action controls */}
            <div className="hidden flex-col gap-2.5 lg:flex">
              {hud.status === 'PLAYING' ? (
                <button
                  type="button"
                  onClick={handlePause}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg border border-[#243456] bg-[#0e162a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:border-[#3c568c] hover:bg-[#162341] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] cursor-pointer"
                >
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  <span>Pause</span>
                </button>
              ) : hud.status === 'PAUSED' ? (
                <button
                  type="button"
                  onClick={handleResume}
                  className="neon-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-4 py-2.5 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>Resume</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handlePlay}
                  className="neon-btn-primary inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#00f0ff] px-4 py-2.5 text-sm font-semibold text-[#060913] transition-colors hover:bg-[#5ceeff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                  <span>{hud.status === 'GAME_OVER' ? 'Play Again' : 'Play'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-lg border border-[#1f2e4f] bg-[#0c1222] px-4 py-2 text-sm font-medium text-[#c7d6f2] transition-colors hover:border-[#324a7c] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                <span>Restart</span>
              </button>
            </div>

            {/* Mode & Display Settings */}
            <section aria-labelledby="settings-heading" className="border-t border-[#1a2540] pt-5">
              <h2 id="settings-heading" className="text-sm font-semibold text-[#dce6fa]">
                Settings
              </h2>

              <div className="mt-3 space-y-3">
                <div>
                  <div className="mb-1.5 text-xs text-[#7c91ba]">Speed</div>
                  <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0c1222] p-1">
                    {(['chill', 'arcade', 'turbo'] as SpeedPreset[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => handleSelectSpeed(opt)}
                        className={`min-h-[36px] rounded-md px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer ${
                          settings.speed === opt
                            ? 'bg-[#1a2848] text-[#7ef9ff]'
                            : 'text-[#8ea2c8] hover:text-white'
                        }`}
                      >
                        {SPEED_CONFIG[opt].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs text-[#7c91ba]">Boundaries</div>
                  <div className="grid grid-cols-2 gap-1 rounded-lg bg-[#0c1222] p-1">
                    <button
                      type="button"
                      onClick={() => handleSelectWallMode('walls')}
                      className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer ${
                        settings.wallMode === 'walls'
                          ? 'bg-[#1a2848] text-[#7ef9ff]'
                          : 'text-[#8ea2c8] hover:text-white'
                      }`}
                    >
                      Solid Walls
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectWallMode('wrap')}
                      className={`min-h-[36px] rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer ${
                        settings.wallMode === 'wrap'
                          ? 'bg-[#1a2848] text-[#7ef9ff]'
                          : 'text-[#8ea2c8] hover:text-white'
                      }`}
                    >
                      Wrap Edges
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleToggleGrid}
                    aria-pressed={settings.showGrid}
                    className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer ${
                      settings.showGrid
                        ? 'border-[#00f0ff]/35 bg-[#00f0ff]/10 text-[#7ef9ff]'
                        : 'border-[#1f2e4f] bg-[#0c1222] text-[#8ea2c8] hover:text-white'
                    }`}
                  >
                    <Grid className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{settings.showGrid ? 'Grid On' : 'Grid Off'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleTouchPad}
                    aria-pressed={settings.showTouchPad}
                    className={`inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00f0ff] whitespace-nowrap cursor-pointer lg:hidden ${
                      settings.showTouchPad
                        ? 'border-[#00f0ff]/35 bg-[#00f0ff]/10 text-[#7ef9ff]'
                        : 'border-[#1f2e4f] bg-[#0c1222] text-[#8ea2c8] hover:text-white'
                    }`}
                  >
                    <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{settings.showTouchPad ? 'D-Pad On' : 'D-Pad Off'}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Local Best Runs */}
            <LeaderboardPanel entries={history} onClear={handleClearScores} />

            {/* Account summary link on sidebar for mobile convenience too */}
            {!user && (
              <div className="border-t border-[#1a2540] pt-4 text-xs text-[#7c91ba] sm:hidden">
                <button
                  type="button"
                  onClick={() => navigate('signup')}
                  className="font-semibold text-[#7ef9ff] hover:text-white cursor-pointer"
                >
                  Create an account
                </button>{' '}
                to sync your profile and high score.
              </div>
            )}

            {/* Quiet keyboard controls legend */}
            <p className="hidden text-xs leading-relaxed text-[#6378a2] lg:block">
              Arrow keys or WASD to steer · Space to pause · R to restart · M to mute
            </p>
          </aside>
        </main>
        </>
      )}

      <OfflineBanner />
    </div>
  );
}
