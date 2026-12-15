# game-asteroids

Vector-kinematic HTML5 Canvas Asteroids arcade engine written in strict TypeScript, featuring Newtonian thrust & drift inertia, seamless $3 	imes 3$ toroidal boundary projection, 3-tier craggy polygon fragmentation, autonomous saucer gunships, and exact toroidal circle-polygon intersection physics.

Live Demo: `https://jmjlabs.github.io/game-asteroids/`

---

## System Intention & Functional Specification

The engineering goal of `game-asteroids` is to implement a zero-dependency 2D vector space combat engine faithfully modeling continuous angular momentum, wrap-around topology, and multi-stage polygon fracture:

1. **Vector Space Display & HUD:** Renders geometric wireframe ships, craggy rotating polygons, thrust flames, particle bursts, live Score, High Score, Wave counter, and remaining vector ship life icons.
2. **Newtonian Ship Controls & Hyperspace:** Supports continuous rotation, directional thrust acceleration along heading vector $(\cos 	heta, \sin 	heta)$ with vacuum inertia drift, non-repeating 4-shot burst cannon, and emergency Hyperspace warp.
3. **Seamless Toroidal Wrap-Around Topology:** Wraps the player ship, drifting asteroids, and projectiles across all four arena boundaries while rendering simultaneous border-straddling vector ghosts and evaluating collisions across wrap seams.
4. **3-Tier Asteroid Fragmentation & Wave Escalation:** Splits `LARGE` (`20 pts`) rocks into two faster diverging `MEDIUM` (`50 pts`) fragments, splits `MEDIUM` into two high-velocity `SMALL` (`100 pts`) shards, vaporizes `SMALL` rocks completely, and escalates asteroid count on every cleared wave.
5. **Autonomous Saucer Gunships, Safe Respawn & Extra Lives:** Spawns Large (`200 pts`, random fire) and Small (`1000 pts`, player-tracking fire) saucers, waits for a clear center perimeter before respawning destroyed ships, awards bonus lives every `10,000 pts`, and transitions cleanly to `GAME_OVER` at zero lives.

---

## Architecture & Data Flow

```text
+---------------------------+     +----------------------------+
| AsteroidsInputController  |     |   requestAnimationFrame    |
| (Rotate/Thrust/Fire/Warp) |     |    (Variable Frame Time)   |
+-------------+-------------+     +--------------+-------------+
              |                                  |
              v                                  v
+----------------------------------------------------------------------------+
|                    AsteroidsEngine (120 Hz Accumulator)                    |
|  [Status FSM: MENU -> PLAYING <-> PAUSED -> GAME_OVER]                     |
|  - Newtonian velocity integration + exponential drag damping               |
|  - Safe-zone wave spawner & center-clear respawn gate                      |
|  - 3-tier asteroid fracture & Small/Large saucer AI targeting              |
+--------------+----------------------+-----------------------+--------------+
               |                      |                       |
               v                      v                       v
  +-------------------------+  +--------------------+  +---------------------+
  | Toroidal Vector Geometry|  | AsteroidsRenderer  |  | AsteroidsAudio (Web)|
  | - Shortest wrap delta   |  | - 3x3 seam ghosts  |  | - Frequency-swept   |
  | - Point-in-poly + edge  |  | - Wireframe hulls  |  |   laser & explosions|
  +-------------------------+  +--------------------+  +---------------------+
```

---

## Module Responsibilities

| Module | Path | Responsibility |
| :--- | :--- | :--- |
| **Types & Contracts** | `src/types.ts` | Entity schemas (`Ship`, `Asteroid`, `Bullet`, `Saucer`, `DebrisParticle`), configuration constants, and snapshot interfaces. |
| **Toroidal Geometry** | `src/geometry.ts` | Modulo coordinate wrapping, shortest toroidal delta vectors, procedural craggy polygon generation, ray-cast point-in-polygon, and segment-distance collision. |
| **Simulation Engine** | `src/engine.ts` | 120 Hz fixed-timestep kinematics, asteroid fragmentation tree, Small/Large saucer targeting AI, safe center respawn gating, and extra-life scoring. |
| **Vector Renderer** | `src/renderer.ts` | HiDPI 2D Canvas wireframe renderer with $3 	imes 3$ toroidal ghost projection so boundary-straddling polygons render cleanly on opposite edges. |
| **Audio Synthesizer** | `src/audio.ts` | Procedural Web Audio exponential frequency sweeps for lasers, tiered explosions, thruster pulses, hyperspace jumps, and extra-life chimes. |
| **Input Controller** | `src/input.ts` | Simultaneous keyboard rotation, thrust polling, edge-triggered fire, and hyperspace trigger reader. |

---

## Design Decisions & Trade-offs

1. **Toroidal Relative-Frame Polygon Collision vs. Naive Bounding Circles**
   - *Decision:* Project bullet and ship coordinates into each asteroid's local coordinate origin using shortest signed toroidal deltas $(\Delta x, \Delta y) \in [-W/2, W/2] 	imes [-H/2, H/2]$, then run a broad-phase radius check followed by exact ray-casting point-in-polygon and edge-segment distance tests.
   - *Trade-off:* Eliminates false-positive deaths inside concave rock notches *and* detects impacts accurately even when an asteroid's center is at `x = 895` and a bullet wraps across the seam to `x = 3`.
2. **$3 	imes 3$ Boundary Ghost Rendering vs. Single-Origin Clipping**
   - *Decision:* Whenever an entity's bounding radius overlaps `0` or `width`/`height`, stroke translated copies offset by $\pm W$ and/or $\pm H$.
   - *Trade-off:* Issues 2–4 path strokes only for the 1–2 rocks actively crossing a screen border, preventing abrupt visual "popping" when large 84 px polygons cross edges.
3. **Center-Perimeter Safe Respawn Gate + Spawn Invulnerability**
   - *Decision:* Hold destroyed ships in limbo (`respawnTimerSec`) until no asteroid or saucer lies within `95 px` toroidal distance of `(W/2, H/2)`, then grant `2.2s` of flashing hull invulnerability.
   - *Trade-off:* Completely prevents unfair chain-deaths when a dense asteroid cluster drifts across the arena midpoint.

---

## Time & Space Complexity

| Operation | Time Complexity | Space Complexity | Notes |
| :--- | :---: | :---: | :--- |
| Fixed Kinematic Step | $O(A + B + D)$ | $O(1)$ | $A \le 44$ asteroid shards, $B \le 6$ bullets, $D \le 60$ debris particles. |
| Broad + Narrow Poly Hit | $O(V)$ | $O(V)$ | $V = 11$ vertices evaluated only when broad-phase distance passes. |
| Collision Resolution Pass | $O(B \cdot A)$ | $O(A)$ | Broad-phase rejects $>96\%$ of pairs in 4 arithmetic operations. |
| Wireframe Render Pass | $O(A \cdot V + D)$ | $O(1)$ | Immediate-mode 2D vector strokes with zero heap allocations on interior entities. |

---

## Edge Cases Handled

- **Cross-Seam Bullet & Ship Collisions:** Shortest toroidal delta projection ensures an asteroid straddling `x = 0 / 900` cannot become intangible on its wrapped half.
- **Wave Spawn Directly on Player Ship:** New waves sample candidate coordinates outside a `145 px` toroidal exclusion zone around the player's active ship position.
- **Respawn Ambush at Center Screen:** Ship re-materialization waits dynamically until passing rocks clear the center safety radius.
- **Held Spacebar Auto-Drain:** Cannon firing uses rising-edge detection (`input.fire && !prevFireHeld`) paired with a 4-active-bullet cap, matching authentic arcade trigger discipline.
- **Negative Modulo Drift:** JavaScript's `%` operator preserves negative signs (`-5 % 900 === -5`); `wrapCoord` enforces `((v % span) + span) % span` across all axes.

---

## Usage & Verification Commands

```bash
# Install dependencies
bun install

# Typecheck strict TypeScript (zero emit)
make lint

# Run unit & integration test suite
make test

# Build production static bundle into ./dist
make build

# Preview production bundle locally
make serve
```

---

## Key Engineering Learnings

- **Toroidal Metric Spaces Simplify Seam Physics:** Computing $\Delta x = 	ext{toroidalDelta}(x_1, x_2, W)$ reduces wrap-around distance and polygon hit-testing to standard Euclidean geometry without duplicating physics entities near borders.
- **Exponential Drag (`Math.exp(-k * dt)`) Is Frame-Rate Invariant:** Unlike naive `v *= 0.99` per-frame multipliers, exponential decay produces identical terminal velocities and stopping distances regardless of physics tick frequency.
- **Divergent Momentum Inheritance on Fracture:** Splitting parent asteroid velocity angles by $\pm 0.65	ext{ rad}$ while stepping up speed ranges produces natural outward V-shaped rock bursts rather than overlapping collinear fragments.

---

## License

MIT License © 2026 Jinto Josan / jmjlabs
