import {
  ASTEROID_SPEC,
  circleIntersectsToroidalPolygon,
  generateAsteroidPolygon,
  toroidalDistanceSq,
  wrapCoord,
} from "./geometry";
import type {
  Asteroid,
  AsteroidSize,
  AsteroidsConfig,
  AsteroidsEvent,
  AsteroidsSnapshot,
  Bullet,
  DebrisParticle,
  GameStatus,
  Saucer,
  SaucerSize,
  Ship,
  ShipInput,
} from "./types";

export const DEFAULT_ASTEROIDS_CONFIG: AsteroidsConfig = {
  width: 900,
  height: 620,
  fixedDt: 1 / 120,
  initialLives: 3,
  extraLifeScoreStep: 10000,
  shipTurnSpeedRad: 4.4,
  shipThrustAccel: 310,
  shipDragPerSec: 0.42,
  shipMaxSpeed: 440,
  bulletSpeed: 540,
  bulletTtlSec: 1.05,
  maxShipBullets: 4,
  initialWaveAsteroids: 4,
};

const HIGH_SCORE_KEY = "jmjlabs.game-asteroids.highscore";

export class AsteroidsEngine {
  private readonly config: AsteroidsConfig;
  private readonly rng: () => number;

  private status: GameStatus = "MENU";
  private score = 0;
  private highScore = 0;
  private nextExtraLifeScore: number;
  private lives: number;
  private wave = 1;
  private nextAsteroidId = 1;

  private ship: Ship;
  private asteroids: Asteroid[] = [];
  private bullets: Bullet[] = [];
  private saucer: Saucer | null = null;
  private debris: DebrisParticle[] = [];

  private saucerSpawnTimerSec = 14;
  private thrustPulseTimer = 0;
  private accumulator = 0;
  private prevFireHeld = false;
  private prevHyperHeld = false;

  private readonly listeners: Array<(ev: AsteroidsEvent) => void> = [];

  constructor(
    overrides: Partial<AsteroidsConfig> = {},
    rng: () => number = Math.random
  ) {
    this.config = { ...DEFAULT_ASTEROIDS_CONFIG, ...overrides };
    this.rng = rng;
    this.lives = this.config.initialLives;
    this.nextExtraLifeScore = this.config.extraLifeScoreStep;
    this.highScore = this.loadHighScore();
    this.ship = this.createCenteredShip(0);
    this.spawnWave(1);
  }

  public onEvent(listener: (ev: AsteroidsEvent) => void): void {
    this.listeners.push(listener);
  }

  public getConfig(): Readonly<AsteroidsConfig> {
    return this.config;
  }

  public startNewGame(): void {
    this.score = 0;
    this.lives = this.config.initialLives;
    this.nextExtraLifeScore = this.config.extraLifeScoreStep;
    this.wave = 1;
    this.accumulator = 0;
    this.bullets = [];
    this.debris = [];
    this.saucer = null;
    this.saucerSpawnTimerSec = 14;
    this.ship = this.createCenteredShip(2.0);
    this.asteroids = [];
    this.spawnWave(this.wave);
    this.status = "PLAYING";
    this.emit({ type: "WAVE_START", wave: this.wave });
  }

  public togglePause(): void {
    if (this.status === "PLAYING") {
      this.status = "PAUSED";
    } else if (this.status === "PAUSED") {
      this.status = "PLAYING";
    } else if (this.status === "MENU" || this.status === "GAME_OVER") {
      this.startNewGame();
    }
  }

  public advanceFrame(elapsedSec: number, input: ShipInput): void {
    if ((this.status === "MENU" || this.status === "GAME_OVER") && input.fire && !this.prevFireHeld) {
      this.prevFireHeld = true;
      this.startNewGame();
      return;
    }

    if (this.status !== "PLAYING") {
      this.prevFireHeld = input.fire;
      this.prevHyperHeld = input.hyperspace;
      return;
    }

    const clamped = Math.min(Math.max(0, elapsedSec), 0.1);
    this.accumulator += clamped;
    const dt = this.config.fixedDt;

    while (this.accumulator >= dt && this.status === "PLAYING") {
      this.stepFixedTick(dt, input);
      this.accumulator -= dt;
    }
  }

  public stepFixedTick(dt: number, input: ShipInput): void {
    const fireTriggered = input.fire && !this.prevFireHeld;
    const hyperTriggered = input.hyperspace && !this.prevHyperHeld;
    this.prevFireHeld = input.fire;
    this.prevHyperHeld = input.hyperspace;

    this.updateShip(dt, input, fireTriggered, hyperTriggered);
    this.updateAsteroids(dt);
    this.updateSaucer(dt);
    this.updateBullets(dt);
    this.updateDebris(dt);
    this.resolveCollisions();

    if (this.status === "PLAYING" && this.asteroids.length === 0 && !this.saucer) {
      this.wave += 1;
      this.spawnWave(this.wave);
      this.emit({ type: "WAVE_START", wave: this.wave });
    }
  }

  private createCenteredShip(invulnerableSec: number): Ship {
    return {
      x: this.config.width / 2,
      y: this.config.height / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      radius: 13,
      thrusting: false,
      alive: true,
      respawnTimerSec: 0,
      invulnerableSec,
      fireCooldownSec: 0,
      hyperspaceCooldownSec: 0,
    };
  }

  public spawnWave(waveNum: number): void {
    const count = Math.min(11, this.config.initialWaveAsteroids + (waveNum - 1));
    const safeRadiusSq = 145 * 145;
    const shipPos = { x: this.ship.x, y: this.ship.y };

    for (let i = 0; i < count; i++) {
      let ax = 0;
      let ay = 0;
      for (let attempt = 0; attempt < 25; attempt++) {
        ax = this.rng() * this.config.width;
        ay = this.rng() * this.config.height;
        if (
          toroidalDistanceSq({ x: ax, y: ay }, shipPos, this.config.width, this.config.height) >
          safeRadiusSq
        ) {
          break;
        }
      }
      this.asteroids.push(this.createAsteroid("LARGE", ax, ay));
    }
  }

  public createAsteroid(
    size: AsteroidSize,
    x: number,
    y: number,
    overrideVx?: number,
    overrideVy?: number
  ): Asteroid {
    const spec = ASTEROID_SPEC[size];
    const heading = this.rng() * Math.PI * 2;
    const speed = spec.minSpeed + this.rng() * (spec.maxSpeed - spec.minSpeed);
    return {
      id: this.nextAsteroidId++,
      x: wrapCoord(x, this.config.width),
      y: wrapCoord(y, this.config.height),
      vx: overrideVx ?? Math.cos(heading) * speed,
      vy: overrideVy ?? Math.sin(heading) * speed,
      angle: this.rng() * Math.PI * 2,
      angularVel: (this.rng() - 0.5) * 2.2,
      size,
      radius: spec.radius,
      points: spec.points,
      localVertices: generateAsteroidPolygon(spec.radius, this.rng),
    };
  }

  private updateShip(
    dt: number,
    input: ShipInput,
    fireTriggered: boolean,
    hyperTriggered: boolean
  ): void {
    if (!this.ship.alive) {
      this.ship.respawnTimerSec -= dt;
      if (this.ship.respawnTimerSec <= 0 && this.isCenterSafeForRespawn()) {
        this.ship = this.createCenteredShip(2.2);
      }
      return;
    }

    if (this.ship.invulnerableSec > 0) {
      this.ship.invulnerableSec = Math.max(0, this.ship.invulnerableSec - dt);
    }
    if (this.ship.fireCooldownSec > 0) {
      this.ship.fireCooldownSec = Math.max(0, this.ship.fireCooldownSec - dt);
    }
    if (this.ship.hyperspaceCooldownSec > 0) {
      this.ship.hyperspaceCooldownSec = Math.max(
        0,
        this.ship.hyperspaceCooldownSec - dt
      );
    }

    // Hyperspace jump: warps instantaneously to a random coordinate anywhere in the sector
    if (hyperTriggered && this.ship.hyperspaceCooldownSec <= 0) {
      this.ship.x = this.rng() * this.config.width;
      this.ship.y = this.rng() * this.config.height;
      this.ship.vx = 0;
      this.ship.vy = 0;
      this.ship.hyperspaceCooldownSec = 1.0;
      this.ship.invulnerableSec = 0.35;
      this.emit({ type: "HYPERSPACE" });
    }

    const rot = Math.max(-1, Math.min(1, input.rotateAxis));
    this.ship.angle += rot * this.config.shipTurnSpeedRad * dt;

    this.ship.thrusting = input.thrust;
    if (input.thrust) {
      this.ship.vx += Math.cos(this.ship.angle) * this.config.shipThrustAccel * dt;
      this.ship.vy += Math.sin(this.ship.angle) * this.config.shipThrustAccel * dt;

      const mag = Math.hypot(this.ship.vx, this.ship.vy);
      if (mag > this.config.shipMaxSpeed) {
        const scale = this.config.shipMaxSpeed / mag;
        this.ship.vx *= scale;
        this.ship.vy *= scale;
      }

      this.thrustPulseTimer -= dt;
      if (this.thrustPulseTimer <= 0) {
        this.thrustPulseTimer = 0.08;
        this.emit({ type: "THRUST_PULSE" });
      }
    }

    // Subtle vacuum damping preserves classic Newtonian drift feel
    const damping = Math.exp(-this.config.shipDragPerSec * dt);
    this.ship.vx *= damping;
    this.ship.vy *= damping;

    this.ship.x = wrapCoord(this.ship.x + this.ship.vx * dt, this.config.width);
    this.ship.y = wrapCoord(this.ship.y + this.ship.vy * dt, this.config.height);

    if (fireTriggered && this.ship.fireCooldownSec <= 0) {
      const activeShipShots = this.bullets.filter(
        (b) => b.active && b.owner === "SHIP"
      ).length;
      if (activeShipShots < this.config.maxShipBullets) {
        const noseX = this.ship.x + Math.cos(this.ship.angle) * (this.ship.radius + 4);
        const noseY = this.ship.y + Math.sin(this.ship.angle) * (this.ship.radius + 4);
        this.bullets.push({
          x: wrapCoord(noseX, this.config.width),
          y: wrapCoord(noseY, this.config.height),
          vx: this.ship.vx * 0.35 + Math.cos(this.ship.angle) * this.config.bulletSpeed,
          vy: this.ship.vy * 0.35 + Math.sin(this.ship.angle) * this.config.bulletSpeed,
          ttlSec: this.config.bulletTtlSec,
          owner: "SHIP",
          active: true,
        });
        this.ship.fireCooldownSec = 0.12;
        this.emit({ type: "FIRE" });
      }
    }
  }

  private isCenterSafeForRespawn(): boolean {
    const center = { x: this.config.width / 2, y: this.config.height / 2 };
    const safeSq = 95 * 95;
    for (const ast of this.asteroids) {
      if (
        toroidalDistanceSq(center, ast, this.config.width, this.config.height) < safeSq
      ) {
        return false;
      }
    }
    if (
      this.saucer &&
      toroidalDistanceSq(center, this.saucer, this.config.width, this.config.height) <
        safeSq
    ) {
      return false;
    }
    return true;
  }

  private updateAsteroids(dt: number): void {
    for (const ast of this.asteroids) {
      ast.x = wrapCoord(ast.x + ast.vx * dt, this.config.width);
      ast.y = wrapCoord(ast.y + ast.vy * dt, this.config.height);
      ast.angle += ast.angularVel * dt;
    }
  }

  private updateSaucer(dt: number): void {
    if (this.saucer && this.saucer.active) {
      this.saucer.x += this.saucer.vx * dt;
      this.saucer.y = wrapCoord(this.saucer.y + this.saucer.vy * dt, this.config.height);

      this.saucer.dirChangeTimerSec -= dt;
      if (this.saucer.dirChangeTimerSec <= 0) {
        this.saucer.dirChangeTimerSec = 1.4 + this.rng() * 1.4;
        const choices = [-75, 0, 75];
        this.saucer.vy = choices[Math.floor(this.rng() * choices.length)] ?? 0;
      }

      this.saucer.fireTimerSec -= dt;
      if (this.saucer.fireTimerSec <= 0 && this.ship.alive) {
        this.saucer.fireTimerSec = this.saucer.size === "SMALL" ? 1.15 : 1.65;
        let aimAngle = this.rng() * Math.PI * 2;
        if (this.saucer.size === "SMALL") {
          // Small saucer tracks player vector with tight accuracy jitter
          aimAngle =
            Math.atan2(this.ship.y - this.saucer.y, this.ship.x - this.saucer.x) +
            (this.rng() - 0.5) * 0.18;
        }
        this.bullets.push({
          x: wrapCoord(this.saucer.x, this.config.width),
          y: wrapCoord(this.saucer.y, this.config.height),
          vx: Math.cos(aimAngle) * (this.config.bulletSpeed * 0.72),
          vy: Math.sin(aimAngle) * (this.config.bulletSpeed * 0.72),
          ttlSec: this.config.bulletTtlSec,
          owner: "SAUCER",
          active: true,
        });
      }

      if (this.saucer.x < -50 || this.saucer.x > this.config.width + 50) {
        this.saucer = null;
      }
      return;
    }

    this.saucerSpawnTimerSec -= dt;
    if (this.saucerSpawnTimerSec <= 0 && this.asteroids.length > 0) {
      const size: SaucerSize =
        this.score >= 10000 || this.rng() < 0.35 ? "SMALL" : "LARGE";
      const fromLeft = this.rng() < 0.5;
      const speed = size === "SMALL" ? 155 : 115;
      this.saucer = {
        x: fromLeft ? -25 : this.config.width + 25,
        y: 60 + this.rng() * (this.config.height - 120),
        vx: fromLeft ? speed : -speed,
        vy: 0,
        size,
        radius: size === "SMALL" ? 12 : 20,
        points: size === "SMALL" ? 1000 : 200,
        fireTimerSec: 1.0,
        dirChangeTimerSec: 1.5,
        active: true,
      };
      this.saucerSpawnTimerSec = 15 + this.rng() * 8;
    }
  }

  private updateBullets(dt: number): void {
    for (const b of this.bullets) {
      if (!b.active) continue;
      b.ttlSec -= dt;
      if (b.ttlSec <= 0) {
        b.active = false;
        continue;
      }
      b.x = wrapCoord(b.x + b.vx * dt, this.config.width);
      b.y = wrapCoord(b.y + b.vy * dt, this.config.height);
    }
    let writeIdx = 0;
    for (let i = 0; i < this.bullets.length; i++) {
      const b = this.bullets[i]!;
      if (b.active) {
        this.bullets[writeIdx++] = b;
      }
    }
    this.bullets.length = writeIdx;
  }

  private updateDebris(dt: number): void {
    for (const p of this.debris) {
      p.ttlSec -= dt;
      p.x = wrapCoord(p.x + p.vx * dt, this.config.width);
      p.y = wrapCoord(p.y + p.vy * dt, this.config.height);
    }
    this.debris = this.debris.filter((p) => p.ttlSec > 0);
  }

  private resolveCollisions(): void {
    const newlySpawned: Asteroid[] = [];
    const destroyedIds = new Set<number>();

    // 1. Bullets vs Asteroids & Saucer & Ship
    for (const b of this.bullets) {
      if (!b.active) continue;

      for (const ast of this.asteroids) {
        if (destroyedIds.has(ast.id)) continue;
        if (
          circleIntersectsToroidalPolygon(
            b,
            2.5,
            ast,
            ast.radius,
            ast.localVertices,
            ast.angle,
            this.config.width,
            this.config.height
          )
        ) {
          b.active = false;
          destroyedIds.add(ast.id);
          this.fragmentAsteroid(ast, newlySpawned, b.owner === "SHIP");
          break;
        }
      }
      if (!b.active) continue;

      if (b.owner === "SHIP" && this.saucer && this.saucer.active) {
        const rSq = (this.saucer.radius + 3) ** 2;
        if (
          toroidalDistanceSq(b, this.saucer, this.config.width, this.config.height) <= rSq
        ) {
          b.active = false;
          this.awardScore(this.saucer.points);
          this.spawnDebrisBurst(this.saucer.x, this.saucer.y, 14);
          this.emit({
            type: "SAUCER_DESTROYED",
            size: this.saucer.size,
            points: this.saucer.points,
          });
          this.saucer = null;
          continue;
        }
      }

      if (
        b.owner === "SAUCER" &&
        this.ship.alive &&
        this.ship.invulnerableSec <= 0
      ) {
        const rSq = (this.ship.radius + 2.5) ** 2;
        if (
          toroidalDistanceSq(b, this.ship, this.config.width, this.config.height) <= rSq
        ) {
          b.active = false;
          this.destroyPlayerShip();
        }
      }
    }

    // 2. Ship vs Asteroids & Saucer
    if (this.ship.alive && this.ship.invulnerableSec <= 0) {
      for (const ast of this.asteroids) {
        if (destroyedIds.has(ast.id)) continue;
        if (
          circleIntersectsToroidalPolygon(
            this.ship,
            this.ship.radius * 0.78,
            ast,
            ast.radius,
            ast.localVertices,
            ast.angle,
            this.config.width,
            this.config.height
          )
        ) {
          destroyedIds.add(ast.id);
          this.fragmentAsteroid(ast, newlySpawned, true);
          this.destroyPlayerShip();
          break;
        }
      }

      if (this.ship.alive && this.saucer && this.saucer.active) {
        const rSq = (this.ship.radius + this.saucer.radius) ** 2;
        if (
          toroidalDistanceSq(
            this.ship,
            this.saucer,
            this.config.width,
            this.config.height
          ) <= rSq
        ) {
          this.saucer = null;
          this.destroyPlayerShip();
        }
      }
    }

    if (destroyedIds.size > 0 || newlySpawned.length > 0) {
      let writeIdx = 0;
      for (let i = 0; i < this.asteroids.length; i++) {
        const a = this.asteroids[i]!;
        if (!destroyedIds.has(a.id)) {
          this.asteroids[writeIdx++] = a;
        }
      }
      this.asteroids.length = writeIdx;
      this.asteroids.push(...newlySpawned);
    }
  }

  private fragmentAsteroid(
    ast: Asteroid,
    outChildren: Asteroid[],
    creditPlayer: boolean
  ): void {
    if (creditPlayer) {
      this.awardScore(ast.points);
    }
    this.spawnDebrisBurst(ast.x, ast.y, ast.size === "LARGE" ? 12 : 8);
    this.emit({ type: "ASTEROID_SPLIT", size: ast.size, points: ast.points });

    const nextSize = ASTEROID_SPEC[ast.size].next;
    if (!nextSize) {
      return;
    }

    const baseHeading = Math.atan2(ast.vy, ast.vx);
    const childSpec = ASTEROID_SPEC[nextSize];
    for (const angleOffset of [-0.65, 0.65]) {
      const theta = baseHeading + angleOffset + (this.rng() - 0.5) * 0.25;
      const speed =
        childSpec.minSpeed + this.rng() * (childSpec.maxSpeed - childSpec.minSpeed);
      outChildren.push(
        this.createAsteroid(
          nextSize,
          ast.x,
          ast.y,
          Math.cos(theta) * speed,
          Math.sin(theta) * speed
        )
      );
    }
  }

  private destroyPlayerShip(): void {
    this.ship.alive = false;
    this.ship.thrusting = false;
    this.ship.respawnTimerSec = 1.4;
    this.spawnDebrisBurst(this.ship.x, this.ship.y, 18);
    this.lives -= 1;
    this.emit({ type: "SHIP_DESTROYED", livesRemaining: this.lives });

    if (this.lives <= 0) {
      this.status = "GAME_OVER";
      this.emit({ type: "GAME_OVER", finalScore: this.score });
    }
  }

  private spawnDebrisBurst(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + this.rng() * 0.3;
      const speed = 35 + this.rng() * 130;
      const ttl = 0.35 + this.rng() * 0.45;
      this.debris.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        ttlSec: ttl,
        maxTtlSec: ttl,
      });
    }
  }

  private awardScore(pts: number): void {
    this.score += pts;
    while (this.score >= this.nextExtraLifeScore) {
      this.lives += 1;
      this.nextExtraLifeScore += this.config.extraLifeScoreStep;
      this.emit({ type: "EXTRA_LIFE", lives: this.lives });
    }
    if (this.score > this.highScore) {
      this.highScore = this.score;
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(HIGH_SCORE_KEY, String(this.highScore));
        }
      } catch {
        // Ignore restricted storage errors
      }
    }
  }

  private loadHighScore(): number {
    try {
      if (typeof localStorage === "undefined") return 0;
      const raw = localStorage.getItem(HIGH_SCORE_KEY);
      const parsed = raw ? Number.parseInt(raw, 10) : 0;
      return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    } catch {
      return 0;
    }
  }

  /** Exposed for deterministic unit & integration testing */
  public getMutableStateForTest(): {
    ship: Ship;
    asteroids: Asteroid[];
    bullets: Bullet[];
    setSaucer: (s: Saucer | null) => void;
    setStatus: (s: GameStatus) => void;
    setLives: (n: number) => void;
  } {
    return {
      ship: this.ship,
      asteroids: this.asteroids,
      bullets: this.bullets,
      setSaucer: (s) => {
        this.saucer = s;
      },
      setStatus: (s) => {
        this.status = s;
      },
      setLives: (n) => {
        this.lives = n;
      },
    };
  }

  public getSnapshot(): AsteroidsSnapshot {
    return {
      status: this.status,
      score: this.score,
      highScore: this.highScore,
      lives: this.lives,
      wave: this.wave,
      ship: { ...this.ship },
      asteroids: this.asteroids.map((a) => ({ ...a })),
      bullets: this.bullets.map((b) => ({ ...b })),
      saucer: this.saucer ? { ...this.saucer } : null,
      debris: this.debris.map((d) => ({ ...d })),
    };
  }

  private emit(ev: AsteroidsEvent): void {
    for (const fn of this.listeners) {
      fn(ev);
    }
  }
}
