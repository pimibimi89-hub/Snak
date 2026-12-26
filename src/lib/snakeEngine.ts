import {
  DIRECTION_VECTOR,
  FOODS_PER_LEVEL,
  GRID_SIZE,
  OPPOSITE_DIRECTION,
  SPEED_CONFIG,
  type BonusFood,
  type Direction,
  type GameStatus,
  type GridPoint,
  type HudSnapshot,
  type SpeedPreset,
  type WallMode,
} from '../types/game';
import { soundEngine } from './audio';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface ShockRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onGameOver: (result: {
    score: number;
    level: number;
    length: number;
    speed: SpeedPreset;
    wallMode: WallMode;
    isNewBest: boolean;
  }) => void;
}

export class NeonSnakeEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private status: GameStatus = 'READY';
  private speed: SpeedPreset = 'arcade';
  private wallMode: WallMode = 'walls';
  private showGrid = true;

  private snake: GridPoint[] = [];
  private prevSnake: GridPoint[] = [];
  private direction: Direction = 'RIGHT';
  private inputQueue: Direction[] = [];

  private food: GridPoint = { x: 14, y: 10 };
  private bonus: BonusFood | null = null;
  private foodsSinceBonus = 0;

  private score = 0;
  private highScore = 0;
  private isNewBest = false;
  private level = 1;
  private foodsInLevel = 0;
  private combo = 0;
  private lastEatAt = 0;
  private deathReason: 'wall' | 'self' | null = null;

  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];
  private shockRings: ShockRing[] = [];
  private shakeMagnitude = 0;
  private levelUpFlash = 0;

  private rafId: number | null = null;
  private lastFrameTime = 0;
  private accumulatorMs = 0;
  private elapsedMs = 0;
  private dpr = 1;
  private boardPx = 480;

  private reducedMotion = false;

  constructor(
    canvas: HTMLCanvasElement,
    initialHighScore: number,
    callbacks: EngineCallbacks
  ) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) {
      throw new Error('Could not initialize 2D canvas context');
    }
    this.ctx = context;
    this.highScore = initialHighScore;
    this.callbacks = callbacks;

    if (typeof window !== 'undefined' && window.matchMedia) {
      this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }

    this.resetBoard(false);
    this.resize();
    this.emitHud();
  }

  public startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = now - this.lastFrameTime;
      this.lastFrameTime = now;
      const dt = Math.min(rawDt, 100);
      this.update(dt, now);
      this.render(now);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  public stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public resize(): void {
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const size = Math.max(240, Math.floor(rect?.width ?? this.canvas.clientWidth ?? 480));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.boardPx = size;
    this.canvas.width = Math.round(size * this.dpr);
    this.canvas.height = Math.round(size * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
  }

  public configure(options: {
    speed?: SpeedPreset;
    wallMode?: WallMode;
    showGrid?: boolean;
    highScore?: number;
  }): void {
    if (options.speed) this.speed = options.speed;
    if (options.wallMode) this.wallMode = options.wallMode;
    if (typeof options.showGrid === 'boolean') this.showGrid = options.showGrid;
    if (typeof options.highScore === 'number') this.highScore = options.highScore;
    this.emitHud();
  }

  public getTickMs(): number {
    const cfg = SPEED_CONFIG[this.speed];
    return Math.max(cfg.minMs, cfg.baseMs - (this.level - 1) * cfg.stepMs);
  }

  public startGame(): void {
    soundEngine.unlock();
    this.resetBoard(false);
    this.status = 'PLAYING';
    soundEngine.playStart();
    this.emitHud();
  }

  public restartGame(): void {
    soundEngine.unlock();
    this.resetBoard(false);
    this.status = 'PLAYING';
    soundEngine.playStart();
    this.emitHud();
  }

  public pauseGame(): void {
    if (this.status !== 'PLAYING') return;
    this.status = 'PAUSED';
    soundEngine.playPause();
    this.emitHud();
  }

  public resumeGame(): void {
    if (this.status !== 'PAUSED') return;
    soundEngine.unlock();
    this.status = 'PLAYING';
    this.lastFrameTime = performance.now();
    soundEngine.playResume();
    this.emitHud();
  }

  public togglePause(): void {
    if (this.status === 'PLAYING') {
      this.pauseGame();
    } else if (this.status === 'PAUSED') {
      this.resumeGame();
    }
  }

  public queueDirection(next: Direction): void {
    soundEngine.unlock();
    if (this.status === 'READY') {
      // Allow starting immediately by pressing a direction key or swiping
      if (next !== OPPOSITE_DIRECTION[this.direction]) {
        this.direction = next;
      }
      this.startGame();
      return;
    }
    if (this.status !== 'PLAYING') return;

    const lastPlanned =
      this.inputQueue.length > 0 ? this.inputQueue[this.inputQueue.length - 1] : this.direction;

    if (next === lastPlanned || next === OPPOSITE_DIRECTION[lastPlanned]) {
      return;
    }
    if (this.inputQueue.length < 2) {
      this.inputQueue.push(next);
      soundEngine.playTurn();
      this.triggerHaptic(8);
    }
  }

  private triggerHaptic(ms: number): void {
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore vibration errors
    }
  }

  private resetBoard(preserveScore: boolean): void {
    const startX = 7;
    const startY = Math.floor(GRID_SIZE / 2);
    this.snake = [
      { x: startX, y: startY },
      { x: startX - 1, y: startY },
      { x: startX - 2, y: startY },
      { x: startX - 3, y: startY },
    ];
    this.prevSnake = this.snake.map((p) => ({ ...p }));
    this.direction = 'RIGHT';
    this.inputQueue = [];
    this.bonus = null;
    this.foodsSinceBonus = 0;
    this.accumulatorMs = 0;
    this.deathReason = null;
    this.particles = [];
    this.floatingTexts = [];
    this.shockRings = [];
    this.shakeMagnitude = 0;
    this.levelUpFlash = 0;

    if (!preserveScore) {
      this.score = 0;
      this.isNewBest = false;
      this.level = 1;
      this.foodsInLevel = 0;
      this.combo = 0;
      this.lastEatAt = 0;
    }

    this.food = this.spawnOpenCell(true);
  }

  private spawnOpenCell(preferAwayFromHead = false): GridPoint {
    const occupied = new Set(this.snake.map((s) => `${s.x},${s.y}`));
    if (this.bonus) {
      occupied.add(`${this.bonus.x},${this.bonus.y}`);
    }
    if (this.food && !preferAwayFromHead) {
      occupied.add(`${this.food.x},${this.food.y}`);
    }

    const head = this.snake[0];
    const open: GridPoint[] = [];
    const far: GridPoint[] = [];

    for (let y = 0; y < GRID_SIZE; y++) {
      for (let x = 0; x < GRID_SIZE; x++) {
        const key = `${x},${y}`;
        if (!occupied.has(key)) {
          const pt = { x, y };
          open.push(pt);
          if (Math.abs(x - head.x) + Math.abs(y - head.y) >= 4) {
            far.push(pt);
          }
        }
      }
    }

    const pool = preferAwayFromHead && far.length > 0 ? far : open;
    if (pool.length === 0) {
      return { x: Math.floor(GRID_SIZE / 2), y: Math.floor(GRID_SIZE / 2) };
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private update(dt: number, now: number): void {
    this.elapsedMs += dt;

    // Decay visual effects even during Game Over / Ready
    if (this.shakeMagnitude > 0) {
      this.shakeMagnitude = Math.max(0, this.shakeMagnitude - dt * 0.032);
    }
    if (this.levelUpFlash > 0) {
      this.levelUpFlash = Math.max(0, this.levelUpFlash - dt * 0.0018);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * (dt / 1000);
      p.y += p.vy * (dt / 1000);
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.life -= dt;
      if (ft.life <= 0) {
        this.floatingTexts.splice(i, 1);
        continue;
      }
      ft.y -= 28 * (dt / 1000);
    }

    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.life -= dt;
      if (r.life <= 0) {
        this.shockRings.splice(i, 1);
        continue;
      }
      const progress = 1 - r.life / r.maxLife;
      r.radius = r.maxRadius * (1 - Math.pow(1 - progress, 3));
    }

    if (this.status !== 'PLAYING') {
      return;
    }

    // Expire bonus food if timer ends
    if (this.bonus && now >= this.bonus.expiresAt) {
      this.bonus = null;
      this.emitHud();
    }

    const tickMs = this.getTickMs();
    this.accumulatorMs += dt;

    while (this.accumulatorMs >= tickMs) {
      this.accumulatorMs -= tickMs;
      this.stepSimulation(now);
      if (this.status !== 'PLAYING') {
        break;
      }
    }
  }

  private stepSimulation(now: number): void {
    this.prevSnake = this.snake.map((p) => ({ ...p }));

    if (this.inputQueue.length > 0) {
      const candidate = this.inputQueue.shift()!;
      if (candidate !== OPPOSITE_DIRECTION[this.direction]) {
        this.direction = candidate;
      }
    }

    const vec = DIRECTION_VECTOR[this.direction];
    const head = this.snake[0];
    let nextX = head.x + vec.x;
    let nextY = head.y + vec.y;

    if (this.wallMode === 'wrap') {
      nextX = (nextX + GRID_SIZE) % GRID_SIZE;
      nextY = (nextY + GRID_SIZE) % GRID_SIZE;
    } else if (nextX < 0 || nextX >= GRID_SIZE || nextY < 0 || nextY >= GRID_SIZE) {
      this.handleGameOver('wall');
      return;
    }

    const willEatFood = nextX === this.food.x && nextY === this.food.y;
    const willEatBonus =
      this.bonus !== null && nextX === this.bonus.x && nextY === this.bonus.y;

    // Self-collision check (tail cell vacates unless growing)
    const bodyLimit = willEatFood || willEatBonus ? this.snake.length : this.snake.length - 1;
    for (let i = 0; i < bodyLimit; i++) {
      if (this.snake[i].x === nextX && this.snake[i].y === nextY) {
        this.handleGameOver('self');
        return;
      }
    }

    this.snake.unshift({ x: nextX, y: nextY });

    if (willEatFood || willEatBonus) {
      // Keep prevSnake length aligned for smooth tail rendering
      this.prevSnake.push({ ...this.prevSnake[this.prevSnake.length - 1] });
    } else {
      this.snake.pop();
    }

    const cell = this.boardPx / GRID_SIZE;
    const fx = (nextX + 0.5) * cell;
    const fy = (nextY + 0.5) * cell;

    if (willEatFood) {
      const withinCombo = this.lastEatAt > 0 && now - this.lastEatAt < 3400;
      this.combo = withinCombo ? Math.min(this.combo + 1, 10) : 1;
      this.lastEatAt = now;

      const mult = SPEED_CONFIG[this.speed].scoreMultiplier;
      const basePts = 10 + (this.level - 1) * 2 + (this.combo >= 3 ? Math.min(this.combo, 8) : 0);
      const earned = Math.round(basePts * mult);
      this.addScore(earned);

      this.foodsInLevel += 1;
      this.foodsSinceBonus += 1;

      soundEngine.playEat(this.combo);
      this.triggerHaptic(18);
      this.spawnBurst(fx, fy, '#ff2a85', 14);
      this.spawnFloatingText(fx, fy - 6, `+${earned}`, '#ff78b4');
      this.shockRings.push({
        x: fx,
        y: fy,
        radius: cell * 0.25,
        maxRadius: cell * 1.45,
        life: 320,
        maxLife: 320,
        color: '#ff2a85',
      });

      // Spawn bonus core every 5 foods when none is active
      if (!this.bonus && this.foodsSinceBonus >= 5) {
        this.foodsSinceBonus = 0;
        const pos = this.spawnOpenCell(true);
        const durationMs = 7000;
        this.bonus = {
          ...pos,
          spawnedAt: now,
          expiresAt: now + durationMs,
          durationMs,
          points: Math.round((45 + this.level * 10) * mult),
        };
      }

      if (this.foodsInLevel >= FOODS_PER_LEVEL) {
        this.foodsInLevel = 0;
        this.level += 1;
        this.levelUpFlash = 1;
        soundEngine.playLevelUp();
        this.spawnFloatingText(this.boardPx * 0.5, this.boardPx * 0.42, `Level ${this.level}`, '#10e88a');
        this.shockRings.push({
          x: fx,
          y: fy,
          radius: cell * 0.4,
          maxRadius: this.boardPx * 0.48,
          life: 480,
          maxLife: 480,
          color: '#10e88a',
        });
      }

      this.food = this.spawnOpenCell(false);
      this.emitHud();
    } else if (willEatBonus && this.bonus) {
      const earned = this.bonus.points;
      this.bonus = null;
      this.addScore(earned);
      soundEngine.playBonus();
      this.triggerHaptic(28);
      this.spawnBurst(fx, fy, '#ffb800', 22);
      this.spawnFloatingText(fx, fy - 8, `+${earned}`, '#ffd566');
      this.shockRings.push({
        x: fx,
        y: fy,
        radius: cell * 0.3,
        maxRadius: cell * 2.1,
        life: 380,
        maxLife: 380,
        color: '#ffb800',
      });
      this.emitHud();
    }
  }

  private addScore(points: number): void {
    this.score += points;
    if (this.score > this.highScore) {
      this.highScore = this.score;
      this.isNewBest = true;
    }
  }

  private handleGameOver(reason: 'wall' | 'self'): void {
    this.status = 'GAME_OVER';
    this.deathReason = reason;
    this.shakeMagnitude = this.reducedMotion ? 0 : 9;
    this.triggerHaptic(60);

    const cell = this.boardPx / GRID_SIZE;
    const head = this.snake[0];
    this.spawnBurst((head.x + 0.5) * cell, (head.y + 0.5) * cell, '#00f0ff', 22);
    this.spawnBurst((head.x + 0.5) * cell, (head.y + 0.5) * cell, '#ff2a85', 14);

    soundEngine.playGameOver(this.isNewBest);
    this.emitHud();
    this.callbacks.onGameOver({
      score: this.score,
      level: this.level,
      length: this.snake.length,
      speed: this.speed,
      wallMode: this.wallMode,
      isNewBest: this.isNewBest,
    });
  }

  private spawnBurst(x: number, y: number, color: string, count: number): void {
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 65 + Math.random() * 145;
      const life = 260 + Math.random() * 260;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life,
        maxLife: life,
        size: 2.2 + Math.random() * 3.1,
        color,
      });
    }
  }

  private spawnFloatingText(x: number, y: number, text: string, color: string): void {
    const clampedX = Math.max(38, Math.min(this.boardPx - 38, x));
    const clampedY = Math.max(24, Math.min(this.boardPx - 20, y));
    this.floatingTexts.push({
      x: clampedX,
      y: clampedY,
      text,
      color,
      life: 720,
      maxLife: 720,
    });
  }

  private emitHud(): void {
    this.callbacks.onHudUpdate({
      status: this.status,
      score: this.score,
      highScore: this.highScore,
      isNewBest: this.isNewBest,
      level: this.level,
      foodsInLevel: this.foodsInLevel,
      foodsPerLevel: FOODS_PER_LEVEL,
      length: this.snake.length,
      combo: this.combo,
      tickMs: this.getTickMs(),
      deathReason: this.deathReason,
      levelUpFlash: this.levelUpFlash,
      bonusActive: this.bonus !== null,
    });
  }

  private render(now: number): void {
    const ctx = this.ctx;
    const size = this.boardPx;
    const cell = size / GRID_SIZE;

    ctx.save();

    if (this.shakeMagnitude > 0.2) {
      const ox = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      const oy = (Math.random() - 0.5) * 2 * this.shakeMagnitude;
      ctx.translate(ox, oy);
    }

    // Background field
    const bgGrad = ctx.createRadialGradient(
      size * 0.5,
      size * 0.5,
      size * 0.08,
      size * 0.5,
      size * 0.5,
      size * 0.78
    );
    bgGrad.addColorStop(0, '#0c1428');
    bgGrad.addColorStop(1, '#070b16');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, size, size);

    // Subtle level-up ambient glow wash
    if (this.levelUpFlash > 0) {
      ctx.fillStyle = `rgba(16, 232, 138, ${this.levelUpFlash * 0.1})`;
      ctx.fillRect(0, 0, size, size);
    }

    // Subtle recessed grid
    if (this.showGrid) {
      ctx.strokeStyle = 'rgba(110, 152, 224, 0.085)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < GRID_SIZE; i++) {
        const pos = Math.round(i * cell) + 0.5;
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, size);
        ctx.moveTo(0, pos);
        ctx.lineTo(size, pos);
      }
      ctx.stroke();

      // Subtle corner intersection dots every 5 cells
      ctx.fillStyle = 'rgba(0, 240, 255, 0.18)';
      for (let y = 5; y < GRID_SIZE; y += 5) {
        for (let x = 5; x < GRID_SIZE; x += 5) {
          ctx.beginPath();
          ctx.arc(x * cell, y * cell, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Wrap-around dashed rim indicator
    if (this.wallMode === 'wrap') {
      ctx.save();
      ctx.strokeStyle = 'rgba(0, 240, 255, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([8, 8]);
      ctx.strokeRect(1, 1, size - 2, size - 2);
      ctx.restore();
    }

    // Shock rings
    for (const r of this.shockRings) {
      const alpha = Math.max(0, r.life / r.maxLife) * 0.65;
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Draw regular neon food orb
    this.renderFood(ctx, cell, this.elapsedMs);

    // Draw bonus core food if active
    if (this.bonus) {
      this.renderBonus(ctx, this.bonus, cell, now);
    }

    // Draw smooth interpolated snake
    const alpha =
      this.status === 'PLAYING' ? Math.min(1, this.accumulatorMs / this.getTickMs()) : 1;
    this.renderSnake(ctx, cell, alpha);

    // Draw particles
    for (const p of this.particles) {
      const t = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = t;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.45 + t * 0.55), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Draw floating score popups
    ctx.save();
    ctx.font = `700 ${Math.max(12, Math.round(cell * 0.58))}px "JetBrains Mono", monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.floatingTexts) {
      const t = Math.max(0, ft.life / ft.maxLife);
      ctx.globalAlpha = Math.min(1, t * 1.4);
      ctx.fillStyle = ft.color;
      ctx.shadowColor = ft.color;
      ctx.shadowBlur = 10;
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.restore();

    ctx.restore();
  }

  private renderFood(ctx: CanvasRenderingContext2D, cell: number, elapsedMs: number): void {
    const cx = (this.food.x + 0.5) * cell;
    const cy = (this.food.y + 0.5) * cell;
    const pulse = this.reducedMotion ? 1 : 1 + Math.sin(elapsedMs * 0.0065) * 0.1;
    const r = cell * 0.32 * pulse;

    ctx.save();
    // Soft outer halo
    const halo = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 2.5);
    halo.addColorStop(0, 'rgba(255, 42, 133, 0.5)');
    halo.addColorStop(1, 'rgba(255, 42, 133, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Orb body
    const orb = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    orb.addColorStop(0, '#ffd6e8');
    orb.addColorStop(0.45, '#ff2a85');
    orb.addColorStop(1, '#a80c51');
    ctx.fillStyle = orb;
    ctx.shadowColor = '#ff2a85';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private renderBonus(
    ctx: CanvasRenderingContext2D,
    bonus: BonusFood,
    cell: number,
    now: number
  ): void {
    const cx = (bonus.x + 0.5) * cell;
    const cy = (bonus.y + 0.5) * cell;
    const remaining = Math.max(0, (bonus.expiresAt - now) / bonus.durationMs);
    const pulse = this.reducedMotion ? 1 : 1 + Math.sin(now * 0.011) * 0.08;
    const r = cell * 0.34 * pulse;

    ctx.save();
    // Countdown ring
    ctx.strokeStyle = 'rgba(255, 184, 0, 0.22)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.48, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffb800';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(
      cx,
      cy,
      cell * 0.48,
      -Math.PI / 2,
      -Math.PI / 2 + Math.PI * 2 * remaining
    );
    ctx.stroke();

    // Glowing diamond core
    ctx.translate(cx, cy);
    ctx.rotate(this.reducedMotion ? Math.PI / 4 : Math.PI / 4 + now * 0.0018);
    ctx.fillStyle = '#ffd666';
    ctx.shadowColor = '#ffb800';
    ctx.shadowBlur = 18;
    const side = r * 1.38;
    ctx.fillRect(-side / 2, -side / 2, side, side);

    ctx.fillStyle = '#fff5d6';
    const inner = r * 0.65;
    ctx.fillRect(-inner / 2, -inner / 2, inner, inner);
    ctx.restore();
  }

  private getInterpolatedPoints(cell: number, alpha: number): GridPoint[] {
    const points: GridPoint[] = [];
    for (let i = 0; i < this.snake.length; i++) {
      const curr = this.snake[i];
      const prev = this.prevSnake[i] ?? curr;
      let dx = curr.x - prev.x;
      let dy = curr.y - prev.y;

      // Avoid lerping across entire screen on portal wrap-around
      if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) {
        points.push({ x: (curr.x + 0.5) * cell, y: (curr.y + 0.5) * cell });
        continue;
      }

      const x = (prev.x + dx * alpha + 0.5) * cell;
      const y = (prev.y + dy * alpha + 0.5) * cell;
      points.push({ x, y });
    }
    return points;
  }

  private renderSnake(ctx: CanvasRenderingContext2D, cell: number, alpha: number): void {
    if (this.snake.length === 0) return;
    const pts = this.getInterpolatedPoints(cell, alpha);
    const baseRadius = cell * 0.37;
    const isDead = this.status === 'GAME_OVER';

    // Draw tubular glow connectors from tail to head
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = pts.length - 1; i > 0; i--) {
      const a = pts[i];
      const b = pts[i - 1];
      // Skip lines that span across portal wrap edges
      if (Math.abs(a.x - b.x) > cell * 1.6 || Math.abs(a.y - b.y) > cell * 1.6) {
        continue;
      }
      const ratio = 1 - i / Math.max(1, pts.length);
      const width = baseRadius * 2 * (0.64 + ratio * 0.36);

      const strokeColor = isDead
        ? i === 1
          ? '#ff4d94'
          : `rgba(255, 42, 133, ${0.42 + ratio * 0.52})`
        : `rgb(${Math.round(6 + ratio * 16)}, ${Math.round(135 + ratio * 105)}, ${Math.round(
            205 + ratio * 50
          )})`;

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = width;
      ctx.shadowColor = isDead ? '#ff2a85' : '#00f0ff';
      ctx.shadowBlur = ratio > 0.7 ? 14 : 6;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }

    // Subtle inner glossy core ridge
    for (let i = pts.length - 1; i > 0; i--) {
      const a = pts[i];
      const b = pts[i - 1];
      if (Math.abs(a.x - b.x) > cell * 1.6 || Math.abs(a.y - b.y) > cell * 1.6) {
        continue;
      }
      const ratio = 1 - i / Math.max(1, pts.length);
      ctx.strokeStyle = isDead
        ? `rgba(255, 190, 215, ${0.15 + ratio * 0.25})`
        : `rgba(185, 252, 255, ${0.18 + ratio * 0.32})`;
      ctx.lineWidth = Math.max(2, baseRadius * 0.5 * (0.6 + ratio * 0.4));
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();

    // Snake head
    const head = pts[0];
    const headRadius = baseRadius * 1.1;
    ctx.save();
    ctx.fillStyle = isDead ? '#ff6ea8' : '#7ef9ff';
    ctx.shadowColor = isDead ? '#ff2a85' : '#00f0ff';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.arc(head.x, head.y, headRadius, 0, Math.PI * 2);
    ctx.fill();

    // Eyes oriented toward travel direction
    const dir = DIRECTION_VECTOR[this.direction];
    const perpX = -dir.y;
    const perpY = dir.x;
    const eyeForward = headRadius * 0.34;
    const eyeSpread = headRadius * 0.42;
    const eyeRadius = Math.max(2.1, cell * 0.082);

    ctx.shadowBlur = 0;
    ctx.fillStyle = '#060913';
    const e1x = head.x + dir.x * eyeForward + perpX * eyeSpread;
    const e1y = head.y + dir.y * eyeForward + perpY * eyeSpread;
    const e2x = head.x + dir.x * eyeForward - perpX * eyeSpread;
    const e2y = head.y + dir.y * eyeForward - perpY * eyeSpread;

    ctx.beginPath();
    ctx.arc(e1x, e1y, eyeRadius, 0, Math.PI * 2);
    ctx.arc(e2x, e2y, eyeRadius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle eye glint
    ctx.fillStyle = isDead ? '#ffccd9' : '#e0ffff';
    ctx.beginPath();
    ctx.arc(e1x + dir.x * 0.7, e1y + dir.y * 0.7, eyeRadius * 0.35, 0, Math.PI * 2);
    ctx.arc(e2x + dir.x * 0.7, e2y + dir.y * 0.7, eyeRadius * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}
