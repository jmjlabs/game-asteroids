import type { AsteroidSize, Vec2 } from "./types";

export const ASTEROID_SPEC: Record<
  AsteroidSize,
  { radius: number; points: number; minSpeed: number; maxSpeed: number; next: AsteroidSize | null }
> = {
  LARGE: { radius: 42, points: 20, minSpeed: 42, maxSpeed: 78, next: "MEDIUM" },
  MEDIUM: { radius: 22, points: 50, minSpeed: 75, maxSpeed: 128, next: "SMALL" },
  SMALL: { radius: 11, points: 100, minSpeed: 115, maxSpeed: 185, next: null },
};

/** Wraps a coordinate into [0, span) with proper modulo for negative values */
export function wrapCoord(value: number, span: number): number {
  return ((value % span) + span) % span;
}

/** Shortest signed delta from `a` to `b` on a toroidal axis of length `span` */
export function toroidalDelta(a: number, b: number, span: number): number {
  let d = b - a;
  if (d > span / 2) d -= span;
  if (d < -span / 2) d += span;
  return d;
}

export function toroidalDistanceSq(
  a: Vec2,
  b: Vec2,
  width: number,
  height: number
): number {
  const dx = toroidalDelta(a.x, b.x, width);
  const dy = toroidalDelta(a.y, b.y, height);
  return dx * dx + dy * dy;
}

/**
 * Generates an irregular craggy vector polygon around the origin with deterministic RNG.
 */
export function generateAsteroidPolygon(
  baseRadius: number,
  rng: () => number,
  vertexCount = 11
): Vec2[] {
  const verts: Vec2[] = [];
  for (let i = 0; i < vertexCount; i++) {
    const theta = (i / vertexCount) * Math.PI * 2;
    const jitter = 0.72 + rng() * 0.42;
    const r = baseRadius * jitter;
    verts.push({
      x: Math.cos(theta) * r,
      y: Math.sin(theta) * r,
    });
  }
  return verts;
}

export function transformVertices(
  localVerts: ReadonlyArray<Vec2>,
  originX: number,
  originY: number,
  angle: number
): Vec2[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return localVerts.map((v) => ({
    x: originX + v.x * cos - v.y * sin,
    y: originY + v.x * sin + v.y * cos,
  }));
}

export function getShipHullVertices(x: number, y: number, angle: number, r: number): Vec2[] {
  const local: Vec2[] = [
    { x: r * 1.25, y: 0 },
    { x: -r * 0.9, y: r * 0.78 },
    { x: -r * 0.52, y: 0 },
    { x: -r * 0.9, y: -r * 0.78 },
  ];
  return transformVertices(local, x, y, angle);
}

/** Ray-casting point-in-polygon test in 2D Cartesian coordinates */
export function pointInPolygon(pt: Vec2, polygon: ReadonlyArray<Vec2>): boolean {
  let inside = false;
  const n = polygon.length;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const pi = polygon[i]!;
    const pj = polygon[j]!;
    const intersects =
      pi.y > pt.y !== pj.y > pt.y &&
      pt.x < ((pj.x - pi.x) * (pt.y - pi.y)) / (pj.y - pi.y) + pi.x;
    if (intersects) inside = !inside;
  }
  return inside;
}

/** Minimum squared distance from point `p` to line segment `a-b` */
export function distToSegmentSq(p: Vec2, a: Vec2, b: Vec2): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (l2 === 0) return (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
  let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2;
  t = Math.max(0, Math.min(1, t));
  const projX = a.x + t * (b.x - a.x);
  const projY = a.y + t * (b.y - a.y);
  return (p.x - projX) ** 2 + (p.y - projY) ** 2;
}

/**
 * Exact circle-vs-polygon collision with toroidal shortest-offset projection,
 * handling bullets and ship hull vertices crossing screen seams accurately.
 */
export function circleIntersectsToroidalPolygon(
  circleCenter: Vec2,
  circleRadius: number,
  polyCenter: Vec2,
  polyBoundingRadius: number,
  localVerts: ReadonlyArray<Vec2>,
  polyAngle: number,
  arenaWidth: number,
  arenaHeight: number
): boolean {
  const dx = toroidalDelta(polyCenter.x, circleCenter.x, arenaWidth);
  const dy = toroidalDelta(polyCenter.y, circleCenter.y, arenaHeight);
  const broadRadius = circleRadius + polyBoundingRadius * 1.18;

  if (dx * dx + dy * dy > broadRadius * broadRadius) {
    return false;
  }

  // Evaluate in polygon's local-centered coordinate frame (0, 0)
  const relPoint: Vec2 = { x: dx, y: dy };
  const worldPoly = transformVertices(localVerts, 0, 0, polyAngle);

  if (pointInPolygon(relPoint, worldPoly)) {
    return true;
  }

  const rSq = circleRadius * circleRadius;
  for (let i = 0; i < worldPoly.length; i++) {
    const a = worldPoly[i]!;
    const b = worldPoly[(i + 1) % worldPoly.length]!;
    if (distToSegmentSq(relPoint, a, b) <= rSq) {
      return true;
    }
  }

  return false;
}
