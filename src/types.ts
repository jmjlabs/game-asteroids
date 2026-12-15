export type GameStatus = "MENU" | "PLAYING" | "PAUSED" | "GAME_OVER";
export type AsteroidSize = "LARGE" | "MEDIUM" | "SMALL";
export type SaucerSize = "LARGE" | "SMALL";
export type BulletOwner = "SHIP" | "SAUCER";

export interface Vec2 {
  x: number;
  y: number;
}

export interface Ship {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number; // radians, -PI/2 is straight up
  radius: number;
  thrusting: boolean;
  alive: boolean;
  respawnTimerSec: number;
  invulnerableSec: number;
  fireCooldownSec: number;
  hyperspaceCooldownSec: number;
}

export interface Asteroid {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  angularVel: number;
  size: AsteroidSize;
  radius: number;
  points: number;
  localVertices: ReadonlyArray<Vec2>;
}

export interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttlSec: number;
  owner: BulletOwner;
  active: boolean;
}

export interface Saucer {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: SaucerSize;
  radius: number;
  points: number;
  fireTimerSec: number;
  dirChangeTimerSec: number;
  active: boolean;
}

export interface DebrisParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ttlSec: number;
  maxTtlSec: number;
}

export interface ShipInput {
  rotateAxis: number; // -1..1
  thrust: boolean;
  fire: boolean;
  hyperspace: boolean;
}

export interface AsteroidsConfig {
  width: number;
  height: number;
  fixedDt: number;
  initialLives: number;
  extraLifeScoreStep: number;
  shipTurnSpeedRad: number;
  shipThrustAccel: number;
  shipDragPerSec: number;
  shipMaxSpeed: number;
  bulletSpeed: number;
  bulletTtlSec: number;
  maxShipBullets: number;
  initialWaveAsteroids: number;
}

export type AsteroidsEvent =
  | { type: "FIRE" }
  | { type: "THRUST_PULSE" }
  | { type: "ASTEROID_SPLIT"; size: AsteroidSize; points: number }
  | { type: "SAUCER_DESTROYED"; size: SaucerSize; points: number }
  | { type: "SHIP_DESTROYED"; livesRemaining: number }
  | { type: "HYPERSPACE" }
  | { type: "EXTRA_LIFE"; lives: number }
  | { type: "WAVE_START"; wave: number }
  | { type: "GAME_OVER"; finalScore: number };

export interface AsteroidsSnapshot {
  status: GameStatus;
  score: number;
  highScore: number;
  lives: number;
  wave: number;
  ship: Readonly<Ship>;
  asteroids: ReadonlyArray<Readonly<Asteroid>>;
  bullets: ReadonlyArray<Readonly<Bullet>>;
  saucer: Readonly<Saucer> | null;
  debris: ReadonlyArray<Readonly<DebrisParticle>>;
}
