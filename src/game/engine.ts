// ── Types ──────────────────────────────────────────────
interface Vec2 { x: number; y: number }

interface Bullet {
  x: number; y: number;
  vx: number; vy: number;
  radius: number;
  color: string;
  glow: string;
  age: number;
  maxAge: number;
  nearMissCounted: boolean;
}

interface Particle {
  x: number; y: number;
  vx: number; vy: number;
  life: number;
  maxLife: number;
  color: string;
  radius: number;
}

interface Trail {
  x: number; y: number;
  alpha: number;
  radius: number;
}

type Phase = 'attract' | 'playing' | 'dead';

type PatternFn = (engine: NeonDodgeArena) => void;

// ── Constants ──────────────────────────────────────────
const PLAYER_RADIUS = 10;
const NEAR_MISS_DIST = 30;
const HIT_DIST = 9;
const SLOW_METER_MAX = 100;
const SLOW_DRAIN_RATE = 25;
const SLOW_FILL_RATE = 8;
const SLOW_TIME_SCALE = 0.3;
const COMBO_DECAY_TIME = 2.0;
const AI_REACT_DIST = 120;
const GRID_SIZE = 50;

// ── Neon Colors ────────────────────────────────────────
const NEON_COLORS = [
  { color: '#ff00ff', glow: '#ff00ff' },
  { color: '#00ffff', glow: '#00ffff' },
  { color: '#ff3366', glow: '#ff3366' },
  { color: '#ffff00', glow: '#ffff00' },
  { color: '#ff6600', glow: '#ff6600' },
  { color: '#33ff33', glow: '#33ff33' },
];

function pickColor() {
  return NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)];
}

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function dist(a: Vec2, b: Vec2) { return Math.hypot(a.x - b.x, a.y - b.y); }
function clamp(v: number, min: number, max: number) { return Math.max(min, Math.min(max, v)); }

// ── Bullet Pattern Generators ──────────────────────────
const patterns: PatternFn[] = [
  // 0: Spiral
  (e) => {
    const cx = e.w / 2, cy = e.h / 2;
    const arms = 3;
    const c = pickColor();
    for (let i = 0; i < arms; i++) {
      const angle = e.patternAngle + (i * Math.PI * 2) / arms;
      const speed = 2.5;
      e.spawnBullet(cx, cy, Math.cos(angle) * speed, Math.sin(angle) * speed, 4, c.color, c.glow, 8);
    }
    e.patternAngle += 0.15;
  },

  // 1: Ring burst from center
  (e) => {
    if (e.patternTick % 60 !== 0) return;
    const cx = e.w / 2, cy = e.h / 2;
    const count = 16 + Math.floor(e.difficulty * 4);
    const c = pickColor();
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + e.patternAngle;
      const speed = 2 + Math.random() * 1.5;
      e.spawnBullet(cx, cy, Math.cos(angle) * speed, Math.sin(angle) * speed, 5, c.color, c.glow, 7);
    }
    e.patternAngle += 0.3;
  },

  // 2: Aimed shots from edges
  (e) => {
    if (e.patternTick % 15 !== 0) return;
    const side = Math.floor(Math.random() * 4);
    let sx: number, sy: number;
    if (side === 0) { sx = Math.random() * e.w; sy = -10; }
    else if (side === 1) { sx = Math.random() * e.w; sy = e.h + 10; }
    else if (side === 2) { sx = -10; sy = Math.random() * e.h; }
    else { sx = e.w + 10; sy = Math.random() * e.h; }
    const angle = Math.atan2(e.player.y - sy, e.player.x - sx);
    const speed = 3 + e.difficulty * 0.5;
    const c = pickColor();
    e.spawnBullet(sx, sy, Math.cos(angle) * speed, Math.sin(angle) * speed, 5, c.color, c.glow, 8);
  },

  // 3: Cross / plus pattern from center
  (e) => {
    if (e.patternTick % 8 !== 0) return;
    const cx = e.w / 2, cy = e.h / 2;
    const c = pickColor();
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + e.patternAngle;
      const speed = 3;
      e.spawnBullet(cx, cy, Math.cos(angle) * speed, Math.sin(angle) * speed, 4, c.color, c.glow, 7);
    }
    e.patternAngle += 0.04;
  },

  // 4: Wave / sine from left
  (e) => {
    if (e.patternTick % 10 !== 0) return;
    const c = pickColor();
    const y = e.h / 2 + Math.sin(e.patternTick * 0.05) * (e.h * 0.35);
    e.spawnBullet(-10, y, 3.5, Math.sin(e.patternTick * 0.1) * 1.5, 4, c.color, c.glow, 8);
    const y2 = e.h / 2 + Math.cos(e.patternTick * 0.05) * (e.h * 0.35);
    e.spawnBullet(e.w + 10, y2, -3.5, Math.cos(e.patternTick * 0.1) * 1.5, 4, c.color, c.glow, 8);
  },

  // 5: Fountain from bottom corners
  (e) => {
    if (e.patternTick % 12 !== 0) return;
    const c = pickColor();
    for (const sx of [50, e.w - 50]) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.2;
      const speed = 3 + Math.random() * 2;
      e.spawnBullet(sx, e.h + 5, Math.cos(angle) * speed, Math.sin(angle) * speed, 5, c.color, c.glow, 9);
    }
  },

  // 6: Double spiral
  (e) => {
    const cx = e.w / 2, cy = e.h / 2;
    const c1 = NEON_COLORS[0], c2 = NEON_COLORS[1];
    const speed = 2.2;
    const a1 = e.patternAngle;
    const a2 = e.patternAngle + Math.PI;
    e.spawnBullet(cx, cy, Math.cos(a1) * speed, Math.sin(a1) * speed, 4, c1.color, c1.glow, 8);
    e.spawnBullet(cx, cy, Math.cos(a2) * speed, Math.sin(a2) * speed, 4, c2.color, c2.glow, 8);
    e.patternAngle += 0.12;
  },

  // 7: Shotgun bursts aimed at player
  (e) => {
    if (e.patternTick % 40 !== 0) return;
    const corners: Vec2[] = [
      { x: 0, y: 0 }, { x: e.w, y: 0 },
      { x: 0, y: e.h }, { x: e.w, y: e.h }
    ];
    const corner = corners[Math.floor(Math.random() * 4)];
    const baseAngle = Math.atan2(e.player.y - corner.y, e.player.x - corner.x);
    const c = pickColor();
    const count = 7;
    for (let i = 0; i < count; i++) {
      const spread = ((i - (count - 1) / 2) / count) * 0.6;
      const angle = baseAngle + spread;
      const speed = 2.5 + Math.random() * 1;
      e.spawnBullet(corner.x, corner.y, Math.cos(angle) * speed, Math.sin(angle) * speed, 5, c.color, c.glow, 9);
    }
  },
];

// ── Main Engine ────────────────────────────────────────
export class NeonDodgeArena {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w = 0; h = 0;

  // Player
  player = { x: 0, y: 0, targetX: 0, targetY: 0, radius: PLAYER_RADIUS };
  trail: Trail[] = [];

  // Bullets
  bullets: Bullet[] = [];
  particles: Particle[] = [];

  // Pattern
  patternIndex = 0;
  patternTimer = 0;
  patternDuration = 5;
  patternTick = 0;
  patternAngle = 0;

  // Scoring
  score = 0;
  displayScore = 0;
  combo = 0;
  maxCombo = 0;
  comboTimer = 0;
  multiplier = 1;
  nearMissFlash = 0;
  totalNearMisses = 0;

  // Slow motion
  slowMeter = 0;
  slowActive = false;
  timeScale = 1;

  // State
  phase: Phase = 'attract';
  difficulty = 1;
  aliveTime = 0;
  deathTimer = 0;
  highScore = 0;

  // Screen shake
  shake = { x: 0, y: 0, intensity: 0 };

  // AI
  aiTarget: Vec2 = { x: 0, y: 0 };
  aiTimer = 0;

  // Input
  mouseX = 0; mouseY = 0;
  mouseDown = false;
  keys = new Set<string>();
  inputReceived = false;

  // Grid offset for scrolling effect
  gridOffset = 0;

  // Animation
  animFrame = 0;
  lastTime = 0;
  running = false;

  // Attract mode text
  attractPulse = 0;

  // Combo popup
  comboPopups: { x: number; y: number; text: string; life: number; color: string }[] = [];

  // Logo image
  logoImage: HTMLImageElement | null = null;
  logoLoaded = false;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
    this.resetGame();
    this.bindEvents();
    this.loadLogo();
  }

  loadLogo() {
    this.logoImage = new Image();
    this.logoImage.onload = () => {
      this.logoLoaded = true;
    };
    this.logoImage.src = '/logo.png';
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    const rect = this.canvas.getBoundingClientRect();
    this.w = rect.width;
    this.h = rect.height;
    this.canvas.width = this.w * dpr;
    this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resetGame() {
    this.player.x = this.w / 2;
    this.player.y = this.h / 2;
    this.player.targetX = this.w / 2;
    this.player.targetY = this.h / 2;
    this.bullets = [];
    this.particles = [];
    this.trail = [];
    this.comboPopups = [];
    this.score = 0;
    this.displayScore = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.comboTimer = 0;
    this.multiplier = 1;
    this.slowMeter = 0;
    this.slowActive = false;
    this.timeScale = 1;
    this.difficulty = 1;
    this.aliveTime = 0;
    this.patternIndex = Math.floor(Math.random() * patterns.length);
    this.patternTimer = 0;
    this.patternTick = 0;
    this.patternAngle = 0;
    this.shake = { x: 0, y: 0, intensity: 0 };
    this.nearMissFlash = 0;
    this.inputReceived = false;
    this.aiTarget = { x: this.w / 2, y: this.h / 2 };
    this.aiTimer = 0;
  }

  bindEvents() {
    const onMove = (x: number, y: number) => {
      const rect = this.canvas.getBoundingClientRect();
      this.mouseX = x - rect.left;
      this.mouseY = y - rect.top;
      if (this.phase === 'playing') {
        this.player.targetX = this.mouseX;
        this.player.targetY = this.mouseY;
      }
    };

    this.canvas.addEventListener('mousemove', (e) => onMove(e.clientX, e.clientY));
    this.canvas.addEventListener('touchmove', (e) => {
      e.preventDefault();
      onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });
    this.canvas.addEventListener('touchstart', (e) => {
      e.preventDefault();
      onMove(e.touches[0].clientX, e.touches[0].clientY);
      this.handleInput();
    }, { passive: false });

    this.canvas.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
      onMove(e.clientX, e.clientY);
      this.handleInput();
    });
    this.canvas.addEventListener('mouseup', () => { this.mouseDown = false; });

    window.addEventListener('keydown', (e) => {
      this.keys.add(e.key);
      this.handleInput();
      if (e.key === ' ' || e.key === 'Shift') {
        if (this.phase === 'playing' && this.slowMeter > 10) {
          this.slowActive = true;
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key);
      if (e.key === ' ' || e.key === 'Shift') {
        this.slowActive = false;
      }
    });

    window.addEventListener('resize', () => this.resize());
  }

  handleInput() {
    if (this.phase === 'attract') {
      this.phase = 'playing';
      this.resetGame();
      this.player.targetX = this.mouseX;
      this.player.targetY = this.mouseY;
      this.player.x = this.mouseX;
      this.player.y = this.mouseY;
      this.inputReceived = true;
    } else if (this.phase === 'dead' && this.deathTimer > 1.5) {
      this.phase = 'playing';
      this.resetGame();
      this.player.targetX = this.mouseX;
      this.player.targetY = this.mouseY;
      this.player.x = this.mouseX;
      this.player.y = this.mouseY;
    }
  }

  spawnBullet(x: number, y: number, vx: number, vy: number, radius: number, color: string, glow: string, maxAge: number) {
    this.bullets.push({ x, y, vx, vy, radius, color, glow, age: 0, maxAge, nearMissCounted: false });
  }

  spawnParticles(x: number, y: number, count: number, color: string, speed = 3) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = Math.random() * speed;
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.5 + Math.random() * 0.8,
        maxLife: 0.5 + Math.random() * 0.8,
        color,
        radius: 1 + Math.random() * 3,
      });
    }
  }

  // AI for attract mode
  updateAI(dt: number) {
    this.aiTimer -= dt;

    // Find threats
    let threatCount = 0;
    let avgThreatX = 0, avgThreatY = 0;

    for (const b of this.bullets) {
      const d = dist(b, this.player);
      if (d < AI_REACT_DIST) {
        threatCount++;
        avgThreatX += b.x + b.vx * 20;
        avgThreatY += b.y + b.vy * 20;
      }
    }

    if (threatCount > 0) {
      avgThreatX /= threatCount;
      avgThreatY /= threatCount;

      // Move away from average threat
      const awayAngle = Math.atan2(this.player.y - avgThreatY, this.player.x - avgThreatX);
      this.aiTarget.x = this.player.x + Math.cos(awayAngle) * 100;
      this.aiTarget.y = this.player.y + Math.sin(awayAngle) * 100;
    } else if (this.aiTimer <= 0) {
      // Wander
      this.aiTarget.x = this.w * 0.2 + Math.random() * this.w * 0.6;
      this.aiTarget.y = this.h * 0.2 + Math.random() * this.h * 0.6;
      this.aiTimer = 1 + Math.random() * 2;
    }

    // Clamp to arena
    this.aiTarget.x = clamp(this.aiTarget.x, 40, this.w - 40);
    this.aiTarget.y = clamp(this.aiTarget.y, 40, this.h - 40);

    this.player.targetX = this.aiTarget.x;
    this.player.targetY = this.aiTarget.y;

    // AI uses slow-mo when lots of threats
    if (threatCount > 8 && this.slowMeter > 30) {
      this.slowActive = true;
    } else {
      this.slowActive = false;
    }
  }

  update(dt: number) {
    const rawDt = dt;

    // Time scale for slow motion
    if (this.slowActive && this.slowMeter > 0) {
      this.timeScale = lerp(this.timeScale, SLOW_TIME_SCALE, 0.1);
      this.slowMeter -= SLOW_DRAIN_RATE * rawDt;
      if (this.slowMeter <= 0) {
        this.slowMeter = 0;
        this.slowActive = false;
      }
    } else {
      this.timeScale = lerp(this.timeScale, 1, 0.1);
      this.slowActive = false;
    }

    dt *= this.timeScale;
    this.attractPulse += rawDt;
    this.gridOffset += dt * 20;

    if (this.phase === 'dead') {
      this.deathTimer += rawDt;
      this.updateParticles(rawDt);
      this.shake.intensity *= 0.95;
      this.shake.x = (Math.random() - 0.5) * this.shake.intensity;
      this.shake.y = (Math.random() - 0.5) * this.shake.intensity;
      return;
    }

    // AI in attract mode
    if (this.phase === 'attract') {
      this.updateAI(dt);
    }

    this.aliveTime += dt;
    this.difficulty = 1 + this.aliveTime * 0.03;

    // Move player towards target
    const smoothing = 0.15;
    this.player.x = lerp(this.player.x, this.player.targetX, smoothing);
    this.player.y = lerp(this.player.y, this.player.targetY, smoothing);
    this.player.x = clamp(this.player.x, PLAYER_RADIUS, this.w - PLAYER_RADIUS);
    this.player.y = clamp(this.player.y, PLAYER_RADIUS, this.h - PLAYER_RADIUS);

    // Trail
    this.trail.unshift({ x: this.player.x, y: this.player.y, alpha: 1, radius: PLAYER_RADIUS });
    if (this.trail.length > 20) this.trail.pop();
    for (const t of this.trail) t.alpha *= 0.88;

    // Pattern management
    this.patternTimer += dt;
    this.patternTick++;
    if (this.patternTimer > this.patternDuration) {
      this.patternTimer = 0;
      this.patternIndex = (this.patternIndex + 1) % patterns.length;
      this.patternAngle = 0;
      this.patternDuration = 4 + Math.random() * 3;
    }

    // Spawn bullets
    patterns[this.patternIndex](this);

    // Also mix in patterns based on difficulty
    if (this.difficulty > 2 && this.patternTick % 90 === 0) {
      const extraPattern = patterns[Math.floor(Math.random() * patterns.length)];
      extraPattern(this);
    }

    // Update bullets
    let nearMissThisFrame = false;
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * this.timeScale;
      b.y += b.vy * this.timeScale;
      b.age += dt;

      // Remove if off screen or too old
      const margin = 50;
      if (b.x < -margin || b.x > this.w + margin || b.y < -margin || b.y > this.h + margin || b.age > b.maxAge) {
        this.bullets.splice(i, 1);
        continue;
      }

      // Collision with player
      const d = dist(b, this.player);
      if (d < HIT_DIST + b.radius) {
        // Hit!
        this.die();
        return;
      }

      // Near miss
      if (!b.nearMissCounted && d < NEAR_MISS_DIST + b.radius) {
        b.nearMissCounted = true;
        nearMissThisFrame = true;
        this.combo++;
        this.comboTimer = COMBO_DECAY_TIME;
        this.totalNearMisses++;
        this.multiplier = 1 + Math.floor(this.combo / 3);
        this.score += 10 * this.multiplier;
        this.slowMeter = Math.min(SLOW_METER_MAX, this.slowMeter + SLOW_FILL_RATE);
        this.nearMissFlash = 0.3;

        // Near miss particle effect
        const mx = (this.player.x + b.x) / 2;
        const my = (this.player.y + b.y) / 2;
        this.spawnParticles(mx, my, 5, '#ffffff', 2);

        // Combo popup
        if (this.combo >= 3 && this.combo % 3 === 0) {
          this.comboPopups.push({
            x: this.player.x,
            y: this.player.y - 30,
            text: `${this.combo}x COMBO!`,
            life: 1.5,
            color: this.combo >= 15 ? '#ff00ff' : this.combo >= 9 ? '#ffff00' : '#00ffff',
          });
        }
      }
    }

    if (nearMissThisFrame) {
      this.nearMissFlash = 0.4;
    }

    // Combo decay
    this.comboTimer -= dt;
    if (this.comboTimer <= 0) {
      this.combo = 0;
      this.multiplier = 1;
      this.comboTimer = 0;
    }

    // Score increases over time
    this.score += dt * 5 * this.multiplier;

    // Lerp display score
    this.displayScore = lerp(this.displayScore, this.score, 0.1);

    // Near miss flash decay
    this.nearMissFlash = Math.max(0, this.nearMissFlash - dt * 2);

    // Update particles
    this.updateParticles(dt);

    // Combo popups
    for (let i = this.comboPopups.length - 1; i >= 0; i--) {
      this.comboPopups[i].life -= dt;
      this.comboPopups[i].y -= dt * 40;
      if (this.comboPopups[i].life <= 0) this.comboPopups.splice(i, 1);
    }

    // Shake decay
    this.shake.intensity *= 0.9;
    this.shake.x = (Math.random() - 0.5) * this.shake.intensity;
    this.shake.y = (Math.random() - 0.5) * this.shake.intensity;

    // Ambient particles
    if (Math.random() < 0.1) {
      this.spawnParticles(
        Math.random() * this.w,
        Math.random() * this.h,
        1,
        NEON_COLORS[Math.floor(Math.random() * NEON_COLORS.length)].color,
        0.5
      );
    }
  }

  updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vx *= 0.98;
      p.vy *= 0.98;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  die() {
    if (this.phase === 'attract') {
      // In attract mode, just reset
      this.resetGame();
      return;
    }
    this.phase = 'dead';
    this.deathTimer = 0;
    this.highScore = Math.max(this.highScore, Math.floor(this.score));
    this.maxCombo = Math.max(this.maxCombo, this.combo);

    // Death explosion
    this.spawnParticles(this.player.x, this.player.y, 60, '#00ffff', 6);
    this.spawnParticles(this.player.x, this.player.y, 40, '#ff00ff', 4);
    this.spawnParticles(this.player.x, this.player.y, 30, '#ffffff', 3);
    this.shake.intensity = 20;
  }

  // ── Rendering ──────────────────────────────────────────
  draw() {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(this.shake.x, this.shake.y);

    // Background
    ctx.fillStyle = '#0a0a12';
    ctx.fillRect(-10, -10, this.w + 20, this.h + 20);

    // Grid
    this.drawGrid();

    // Arena border
    this.drawArenaBorder();

    // Particles (behind)
    this.drawParticles();

    // Bullets
    this.drawBullets();

    // Player
    if (this.phase !== 'dead') {
      this.drawPlayer();
    }

    // Combo popups
    this.drawComboPopups();

    // HUD
    this.drawHUD();

    // Attract mode overlay
    if (this.phase === 'attract') {
      this.drawAttractOverlay();
    }

    // Death screen
    if (this.phase === 'dead') {
      this.drawDeathScreen();
    }

    // Near miss flash
    if (this.nearMissFlash > 0) {
      ctx.fillStyle = `rgba(0, 255, 255, ${this.nearMissFlash * 0.15})`;
      ctx.fillRect(0, 0, this.w, this.h);
    }

    // Slow-mo vignette
    if (this.timeScale < 0.8) {
      const vignetteAlpha = (1 - this.timeScale) * 0.4;
      const gradient = ctx.createRadialGradient(this.w / 2, this.h / 2, this.w * 0.3, this.w / 2, this.h / 2, this.w * 0.7);
      gradient.addColorStop(0, 'rgba(0,0,0,0)');
      gradient.addColorStop(1, `rgba(80, 0, 120, ${vignetteAlpha})`);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, this.w, this.h);
    }

    ctx.restore();
  }

  drawGrid() {
    const ctx = this.ctx;
    ctx.strokeStyle = 'rgba(40, 40, 80, 0.3)';
    ctx.lineWidth = 0.5;
    const offset = this.gridOffset % GRID_SIZE;

    for (let x = -offset; x < this.w + GRID_SIZE; x += GRID_SIZE) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.h);
      ctx.stroke();
    }
    for (let y = -offset; y < this.h + GRID_SIZE; y += GRID_SIZE) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(this.w, y);
      ctx.stroke();
    }
  }

  drawArenaBorder() {
    const ctx = this.ctx;
    const pulse = Math.sin(this.attractPulse * 2) * 0.3 + 0.7;
    ctx.strokeStyle = `rgba(0, 255, 255, ${0.2 * pulse})`;
    ctx.lineWidth = 2;
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 10;
    ctx.strokeRect(5, 5, this.w - 10, this.h - 10);
    ctx.shadowBlur = 0;
  }

  drawPlayer() {
    const ctx = this.ctx;
    const { x, y, radius } = this.player;

    // Draw trail
    for (let i = this.trail.length - 1; i >= 0; i--) {
      const t = this.trail[i];
      const alpha = t.alpha * 0.4;
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.radius * (1 - i * 0.03), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(0, 255, 255, ${alpha})`;
      ctx.fill();
    }

    // Outer glow
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 25;
    ctx.beginPath();
    ctx.arc(x, y, radius + 3, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0, 255, 255, 0.15)';
    ctx.fill();

    // Player orb
    ctx.shadowBlur = 15;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    const grad = ctx.createRadialGradient(x - 3, y - 3, 0, x, y, radius);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.4, '#00ffff');
    grad.addColorStop(1, '#0066ff');
    ctx.fillStyle = grad;
    ctx.fill();

    // Near-miss indicator ring
    if (this.combo > 0) {
      const ringAlpha = Math.min(1, this.combo / 10);
      ctx.strokeStyle = `rgba(255, 0, 255, ${ringAlpha * 0.5})`;
      ctx.lineWidth = 1.5;
      ctx.shadowColor = '#ff00ff';
      ctx.shadowBlur = 10;
      const ringRadius = NEAR_MISS_DIST + 5 + Math.sin(this.attractPulse * 4) * 3;
      ctx.beginPath();
      ctx.arc(x, y, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.shadowBlur = 0;
  }

  drawBullets() {
    const ctx = this.ctx;
    for (const b of this.bullets) {
      const fadeIn = Math.min(1, b.age * 5);
      const fadeOut = b.maxAge - b.age < 0.5 ? (b.maxAge - b.age) * 2 : 1;
      const alpha = fadeIn * fadeOut;

      ctx.globalAlpha = alpha;
      ctx.shadowColor = b.glow;
      ctx.shadowBlur = 12;

      // Outer glow
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius + 2, 0, Math.PI * 2);
      ctx.fillStyle = b.glow + '33';
      ctx.fill();

      // Core
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
      ctx.fillStyle = b.color;
      ctx.fill();

      // Hot center
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.radius * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }

  drawParticles() {
    const ctx = this.ctx;
    for (const p of this.particles) {
      const alpha = p.life / p.maxLife;
      ctx.globalAlpha = alpha;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * alpha, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.shadowBlur = 0;
  }

  drawComboPopups() {
    const ctx = this.ctx;
    for (const popup of this.comboPopups) {
      const alpha = Math.min(1, popup.life);
      const scale = 1 + (1 - alpha) * 0.5;
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(popup.x, popup.y);
      ctx.scale(scale, scale);
      ctx.font = 'bold 18px monospace';
      ctx.textAlign = 'center';
      ctx.shadowColor = popup.color;
      ctx.shadowBlur = 15;
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.text, 0, 0);
      ctx.shadowBlur = 0;
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawHUD() {
    const ctx = this.ctx;

    if (this.phase === 'attract') return;

    // Score
    ctx.font = 'bold 24px monospace';
    ctx.textAlign = 'left';
    ctx.shadowColor = '#00ffff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#00ffff';
    ctx.fillText(`SCORE: ${Math.floor(this.displayScore)}`, 20, 35);
    ctx.shadowBlur = 0;

    // Combo
    if (this.combo > 0) {
      ctx.font = 'bold 18px monospace';
      const comboColor = this.combo >= 15 ? '#ff00ff' : this.combo >= 9 ? '#ffff00' : '#00ffff';
      ctx.shadowColor = comboColor;
      ctx.shadowBlur = 8;
      ctx.fillStyle = comboColor;
      ctx.fillText(`COMBO: ${this.combo}  ×${this.multiplier}`, 20, 60);
      ctx.shadowBlur = 0;
    }

    // High score
    if (this.highScore > 0) {
      ctx.font = '14px monospace';
      ctx.fillStyle = 'rgba(255,255,255,0.4)';
      ctx.fillText(`HI: ${this.highScore}`, 20, 82);
    }

    // Slow-motion meter
    this.drawSlowMeter();
  }

  drawSlowMeter() {
    const ctx = this.ctx;
    const barW = 180;
    const barH = 12;
    const x = this.w - barW - 20;
    const y = 25;

    // Label
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = this.slowActive ? '#ff00ff' : 'rgba(255,255,255,0.5)';
    ctx.fillText(this.slowActive ? 'SLOW-MO ACTIVE' : 'SLOW-MO [SPACE]', this.w - 20, y - 5);

    // Bar background
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(x, y, barW, barH);

    // Bar fill
    const fillW = (this.slowMeter / SLOW_METER_MAX) * barW;
    const barGrad = ctx.createLinearGradient(x, 0, x + barW, 0);
    barGrad.addColorStop(0, '#ff00ff');
    barGrad.addColorStop(1, '#00ffff');
    ctx.fillStyle = barGrad;
    ctx.shadowColor = '#ff00ff';
    ctx.shadowBlur = this.slowActive ? 15 : 5;
    ctx.fillRect(x, y, fillW, barH);

    // Bar border
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, barW, barH);
    ctx.shadowBlur = 0;
  }

  drawAttractOverlay() {
    const ctx = this.ctx;
    const titlePulse = Math.sin(this.attractPulse * 2) * 0.2 + 0.8;
    ctx.save();

    // Draw logo if loaded, otherwise fallback to text
    if (this.logoLoaded && this.logoImage) {
      ctx.globalAlpha = titlePulse;
      
      // Calculate logo size - make it responsive
      const maxLogoWidth = Math.min(this.w * 0.6, 400);
      const logoAspect = this.logoImage.width / this.logoImage.height;
      const logoWidth = maxLogoWidth;
      const logoHeight = logoWidth / logoAspect;
      
      // Center the logo
      const logoX = (this.w - logoWidth) / 2;
      const logoY = this.h * 0.08;
      
      // Add glow effect to logo
      ctx.shadowColor = '#ff00ff';
      ctx.shadowBlur = 30 + Math.sin(this.attractPulse * 3) * 10;
      ctx.drawImage(this.logoImage, logoX, logoY, logoWidth, logoHeight);
      ctx.shadowBlur = 0;
    } else {
      // Fallback text title
      ctx.globalAlpha = titlePulse;
      ctx.font = 'bold 48px monospace';
      ctx.textAlign = 'center';
      ctx.shadowColor = '#ff00ff';
      ctx.shadowBlur = 30;
      ctx.fillStyle = '#ff00ff';
      ctx.fillText('NEON DODGE', this.w / 2, this.h * 0.22);

      ctx.font = 'bold 28px monospace';
      ctx.shadowColor = '#00ffff';
      ctx.shadowBlur = 20;
      ctx.fillStyle = '#00ffff';
      ctx.fillText('ARENA', this.w / 2, this.h * 0.29);
    }

    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';

    // Blink "click/tap to play"
    const blinkAlpha = Math.sin(this.attractPulse * 3) * 0.4 + 0.6;
    ctx.globalAlpha = blinkAlpha;
    ctx.font = 'bold 18px monospace';
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('CLICK OR TAP TO PLAY', this.w / 2, this.h * 0.78);

    ctx.globalAlpha = 0.5;
    ctx.font = '14px monospace';
    ctx.fillStyle = '#aaaaaa';
    ctx.fillText('MOVE: MOUSE  •  SLOW-MO: SPACE / SHIFT', this.w / 2, this.h * 0.84);
    ctx.fillText('DODGE BULLETS • NEAR-MISS FOR COMBOS', this.w / 2, this.h * 0.88);

    // Show attract-mode score
    ctx.globalAlpha = 0.4;
    ctx.font = '14px monospace';
    ctx.fillStyle = '#888';
    ctx.fillText(`AI SCORE: ${Math.floor(this.score)}`, this.w / 2, this.h * 0.94);

    ctx.restore();
  }

  drawDeathScreen() {
    const ctx = this.ctx;
    const alpha = Math.min(1, this.deathTimer * 1.5);

    ctx.save();
    ctx.globalAlpha = alpha * 0.6;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, this.w, this.h);
    ctx.globalAlpha = alpha;

    ctx.font = 'bold 42px monospace';
    ctx.textAlign = 'center';
    ctx.shadowColor = '#ff3366';
    ctx.shadowBlur = 25;
    ctx.fillStyle = '#ff3366';
    ctx.fillText('DESTROYED', this.w / 2, this.h * 0.32);

    ctx.shadowBlur = 10;
    ctx.font = '24px monospace';
    ctx.fillStyle = '#00ffff';
    ctx.fillText(`SCORE: ${Math.floor(this.score)}`, this.w / 2, this.h * 0.44);

    if (Math.floor(this.score) >= this.highScore && this.highScore > 0) {
      ctx.font = 'bold 16px monospace';
      ctx.fillStyle = '#ffff00';
      ctx.shadowColor = '#ffff00';
      ctx.fillText('★ NEW HIGH SCORE ★', this.w / 2, this.h * 0.50);
    }

    ctx.font = '18px monospace';
    ctx.fillStyle = '#ff00ff';
    ctx.fillText(`MAX COMBO: ${this.maxCombo}`, this.w / 2, this.h * 0.56);
    ctx.fillStyle = '#33ff33';
    ctx.fillText(`NEAR MISSES: ${this.totalNearMisses}`, this.w / 2, this.h * 0.62);

    if (this.deathTimer > 1.5) {
      const blinkAlpha = Math.sin(this.attractPulse * 3) * 0.4 + 0.6;
      ctx.globalAlpha = blinkAlpha;
      ctx.font = 'bold 18px monospace';
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.fillStyle = '#ffffff';
      ctx.fillText('CLICK TO RETRY', this.w / 2, this.h * 0.76);
    }

    ctx.restore();
  }

  // ── Game Loop ──────────────────────────────────────────
  start() {
    this.running = true;
    this.lastTime = performance.now();
    this.phase = 'attract';
    this.resetGame();
    this.loop();
  }

  stop() {
    this.running = false;
    if (this.animFrame) cancelAnimationFrame(this.animFrame);
  }

  loop = () => {
    if (!this.running) return;
    const now = performance.now();
    let dt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    dt = Math.min(dt, 0.05); // cap

    this.update(dt);
    this.draw();
    this.animFrame = requestAnimationFrame(this.loop);
  };
}
