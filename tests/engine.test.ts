import { describe, expect, test } from "bun:test";
import { AsteroidsEngine } from "../src/engine";

describe("AsteroidsEngine Functional Specification Suite", () => {
  test("rotates ship, accelerates along heading vector with inertia, and wraps toroidally", () => {
    const engine = new AsteroidsEngine();
    engine.startNewGame();
    const state = engine.getMutableStateForTest();
    state.asteroids.length = 0; // Clear rocks for pure kinematic test

    const initialAngle = engine.getSnapshot().ship.angle;
    engine.stepFixedTick(0.25, {
      rotateAxis: 1,
      thrust: false,
      fire: false,
      hyperspace: false,
    });
    expect(engine.getSnapshot().ship.angle).toBeGreaterThan(initialAngle);

    // Point straight right (angle = 0) near right boundary and thrust across x = 900 seam
    state.ship.angle = 0;
    state.ship.x = 895;
    state.ship.y = 310;

    for (let i = 0; i < 30; i++) {
      engine.stepFixedTick(1 / 60, {
        rotateAxis: 0,
        thrust: true,
        fire: false,
        hyperspace: false,
      });
    }

    const afterThrust = engine.getSnapshot().ship;
    expect(afterThrust.vx).toBeGreaterThan(50);
    expect(afterThrust.x).toBeLessThan(200); // Wrapped across right border to left side

    // Release thrust and verify ship continues coasting via Newtonian inertia
    const xBeforeCoast = afterThrust.x;
    engine.stepFixedTick(0.1, {
      rotateAxis: 0,
      thrust: false,
      fire: false,
      hyperspace: false,
    });
    expect(engine.getSnapshot().ship.x).toBeGreaterThan(xBeforeCoast);
  });

  test("splits LARGE -> 2 MEDIUM -> 4 SMALL -> Destroyed and awards tiered arcade points", () => {
    const engine = new AsteroidsEngine();
    engine.startNewGame();
    const state = engine.getMutableStateForTest();
    state.asteroids.length = 0;

    // 1. Spawn single LARGE asteroid (20 pts)
    const large = engine.createAsteroid("LARGE", 400, 200, 0, 0);
    state.asteroids.push(large);
    state.bullets.push({
      x: 400,
      y: 200,
      vx: 0,
      vy: -400,
      ttlSec: 1,
      owner: "SHIP",
      active: true,
    });

    engine.stepFixedTick(1 / 120, {
      rotateAxis: 0,
      thrust: false,
      fire: false,
      hyperspace: false,
    });

    expect(state.asteroids.length).toBe(2);
    expect(state.asteroids.every((a) => a.size === "MEDIUM")).toBe(true);
    expect(engine.getSnapshot().score).toBe(20);

    // 2. Hit first MEDIUM asteroid (50 pts) -> splits into 2 SMALL + 1 remaining MEDIUM = 3
    const med = state.asteroids[0]!;
    state.bullets.push({
      x: med.x,
      y: med.y,
      vx: 0,
      vy: -400,
      ttlSec: 1,
      owner: "SHIP",
      active: true,
    });
    engine.stepFixedTick(1 / 120, {
      rotateAxis: 0,
      thrust: false,
      fire: false,
      hyperspace: false,
    });

    expect(state.asteroids.filter((a) => a.size === "SMALL").length).toBe(2);
    expect(engine.getSnapshot().score).toBe(70);

    // 3. Hit one SMALL asteroid (100 pts) -> completely vaporized (no sub-fragments)
    const small = state.asteroids.find((a) => a.size === "SMALL")!;
    small.x = 120;
    small.y = 120;
    const countBeforeSmall = state.asteroids.length;
    state.bullets.push({
      x: small.x,
      y: small.y,
      vx: 0,
      vy: -400,
      ttlSec: 1,
      owner: "SHIP",
      active: true,
    });
    engine.stepFixedTick(1 / 120, {
      rotateAxis: 0,
      thrust: false,
      fire: false,
      hyperspace: false,
    });

    expect(state.asteroids.length).toBe(countBeforeSmall - 1);
    expect(engine.getSnapshot().score).toBe(170);
  });

  test("advances wave automatically when all asteroids in sector are cleared", () => {
    const engine = new AsteroidsEngine();
    engine.startNewGame();
    const state = engine.getMutableStateForTest();
    expect(engine.getSnapshot().wave).toBe(1);

    state.asteroids.length = 0;
    state.setSaucer(null);
    engine.stepFixedTick(1 / 120, {
      rotateAxis: 0,
      thrust: false,
      fire: false,
      hyperspace: false,
    });

    expect(engine.getSnapshot().wave).toBe(2);
    expect(engine.getSnapshot().asteroids.length).toBe(5);
  });

  test("decrements lives on ship collision, grants extra life at 10,000 pts, and ends game at 0 lives", () => {
    const engine = new AsteroidsEngine({ initialLives: 1, extraLifeScoreStep: 1000 });
    engine.startNewGame();
    const state = engine.getMutableStateForTest();
    state.asteroids.length = 0;

    // Destroy small saucer (1000 pts) -> triggers +1 extra life (lives: 1 -> 2)
    state.setSaucer({
      x: 200,
      y: 200,
      vx: 100,
      vy: 0,
      size: "SMALL",
      radius: 12,
      points: 1000,
      fireTimerSec: 5,
      dirChangeTimerSec: 5,
      active: true,
    });
    state.bullets.push({
      x: 200,
      y: 200,
      vx: 0,
      vy: -300,
      ttlSec: 1,
      owner: "SHIP",
      active: true,
    });
    engine.stepFixedTick(1 / 120, {
      rotateAxis: 0,
      thrust: false,
      fire: false,
      hyperspace: false,
    });
    expect(engine.getSnapshot().lives).toBe(2);

    // Exhaust both lives via collision
    state.setLives(1);
    state.ship.invulnerableSec = 0;
    state.asteroids.push(engine.createAsteroid("LARGE", state.ship.x, state.ship.y, 0, 0));

    engine.stepFixedTick(1 / 120, {
      rotateAxis: 0,
      thrust: false,
      fire: false,
      hyperspace: false,
    });
    expect(engine.getSnapshot().lives).toBe(0);
    expect(engine.getSnapshot().status).toBe("GAME_OVER");
  });
});
