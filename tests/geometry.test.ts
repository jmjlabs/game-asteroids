import { describe, expect, test } from "bun:test";
import {
  circleIntersectsToroidalPolygon,
  toroidalDelta,
  wrapCoord,
} from "../src/geometry";
import type { Vec2 } from "../src/types";

describe("Toroidal Vector Geometry & Polygon Intersection", () => {
  test("wraps negative and overflowing coordinates into [0, span)", () => {
    expect(wrapCoord(-15, 900)).toBe(885);
    expect(wrapCoord(925, 900)).toBe(25);
    expect(toroidalDelta(895, 5, 900)).toBe(10);
    expect(toroidalDelta(5, 895, 900)).toBe(-10);
  });

  test("detects circle-vs-polygon collision across toroidal screen wrap seams", () => {
    const squareLocal: Vec2[] = [
      { x: -20, y: -20 },
      { x: 20, y: -20 },
      { x: 20, y: 20 },
      { x: -20, y: 20 },
    ];

    // Asteroid centered near right edge x = 892; bullet wrapped to left edge x = 4
    const hitAcrossSeam = circleIntersectsToroidalPolygon(
      { x: 4, y: 300 },
      3,
      { x: 892, y: 300 },
      28,
      squareLocal,
      0,
      900,
      620
    );
    expect(hitAcrossSeam).toBe(true);

    const clearMiss = circleIntersectsToroidalPolygon(
      { x: 100, y: 300 },
      3,
      { x: 892, y: 300 },
      28,
      squareLocal,
      0,
      900,
      620
    );
    expect(clearMiss).toBe(false);
  });
});
