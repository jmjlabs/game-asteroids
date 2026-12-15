import { getShipHullVertices, transformVertices } from "./geometry";
import type { AsteroidsConfig, AsteroidsSnapshot, Vec2 } from "./types";

const PALETTE = {
  charcoal: "#111312",
  paper: "#FAF9F6",
  emeraldDeep: "#1B634B",
  emeraldBright: "#56C29C",
  saucerCoral: "#E06C75",
};

export class AsteroidsRenderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly config: AsteroidsConfig;

  constructor(canvas: HTMLCanvasElement, config: AsteroidsConfig) {
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Unable to acquire 2D context");
    }
    this.ctx = ctx;
    this.config = config;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = config.width * dpr;
    canvas.height = config.height * dpr;
    this.ctx.scale(dpr, dpr);
  }

  public render(snap: AsteroidsSnapshot): void {
    const { ctx, config } = this;
    ctx.fillStyle = PALETTE.charcoal;
    ctx.fillRect(0, 0, config.width, config.height);

    this.drawAsteroids(snap);
    this.drawSaucer(snap);
    this.drawShip(snap);
    this.drawBullets(snap);
    this.drawDebris(snap);
    this.drawHud(snap);

    if (snap.status !== "PLAYING") {
      this.drawModal(snap);
    }
  }

  /**
   * Renders a vector polygon across all overlapping toroidal ghosts (up to 3x3 offsets)
   * so shapes slicing across screen borders appear seamless on both edges simultaneously.
   */
  private strokeToroidalPolygon(
    centerX: number,
    centerY: number,
    radius: number,
    buildVerts: (cx: number, cy: number) => Vec2[],
    strokeColor: string,
    lineWidth = 1.6
  ): void {
    const { ctx, config } = this;
    const offsetsX = [0];
    const offsetsY = [0];

    if (centerX - radius < 0) offsetsX.push(config.width);
    if (centerX + radius > config.width) offsetsX.push(-config.width);
    if (centerY - radius < 0) offsetsY.push(config.height);
    if (centerY + radius > config.height) offsetsY.push(-config.height);

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;

    for (const ox of offsetsX) {
      for (const oy of offsetsY) {
        const verts = buildVerts(centerX + ox, centerY + oy);
        if (verts.length === 0) continue;
        ctx.beginPath();
        ctx.moveTo(verts[0]!.x, verts[0]!.y);
        for (let i = 1; i < verts.length; i++) {
          ctx.lineTo(verts[i]!.x, verts[i]!.y);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  private drawAsteroids(snap: AsteroidsSnapshot): void {
    for (const ast of snap.asteroids) {
      this.strokeToroidalPolygon(
        ast.x,
        ast.y,
        ast.radius * 1.2,
        (cx, cy) => transformVertices(ast.localVertices, cx, cy, ast.angle),
        PALETTE.paper,
        1.5
      );
    }
  }

  private drawShip(snap: AsteroidsSnapshot): void {
    const ship = snap.ship;
    if (!ship.alive) return;
    if (ship.invulnerableSec > 0 && Math.floor(ship.invulnerableSec * 14) % 2 === 0) {
      return;
    }

    this.strokeToroidalPolygon(
      ship.x,
      ship.y,
      ship.radius * 1.5,
      (cx, cy) => getShipHullVertices(cx, cy, ship.angle, ship.radius),
      PALETTE.emeraldBright,
      1.8
    );

    if (ship.thrusting) {
      const flameLocal: Vec2[] = [
        { x: -ship.radius * 0.62, y: ship.radius * 0.34 },
        { x: -ship.radius * (1.35 + Math.random() * 0.35), y: 0 },
        { x: -ship.radius * 0.62, y: -ship.radius * 0.34 },
      ];
      this.strokeToroidalPolygon(
        ship.x,
        ship.y,
        ship.radius * 1.8,
        (cx, cy) => transformVertices(flameLocal, cx, cy, ship.angle),
        PALETTE.paper,
        1.3
      );
    }
  }

  private drawSaucer(snap: AsteroidsSnapshot): void {
    if (!snap.saucer || !snap.saucer.active) return;
    const { ctx } = this;
    const s = snap.saucer;
    const r = s.radius;

    ctx.strokeStyle = PALETTE.saucerCoral;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s.x - r, s.y);
    ctx.lineTo(s.x - r * 0.5, s.y - r * 0.45);
    ctx.lineTo(s.x + r * 0.5, s.y - r * 0.45);
    ctx.lineTo(s.x + r, s.y);
    ctx.lineTo(s.x + r * 0.55, s.y + r * 0.42);
    ctx.lineTo(s.x - r * 0.55, s.y + r * 0.42);
    ctx.closePath();
    ctx.moveTo(s.x - r, s.y);
    ctx.lineTo(s.x + r, s.y);
    ctx.moveTo(s.x - r * 0.35, s.y - r * 0.45);
    ctx.lineTo(s.x - r * 0.18, s.y - r * 0.82);
    ctx.lineTo(s.x + r * 0.18, s.y - r * 0.82);
    ctx.lineTo(s.x + r * 0.35, s.y - r * 0.45);
    ctx.stroke();
  }

  private drawBullets(snap: AsteroidsSnapshot): void {
    const { ctx } = this;
    for (const b of snap.bullets) {
      if (!b.active) continue;
      ctx.fillStyle = b.owner === "SHIP" ? PALETTE.emeraldBright : PALETTE.saucerCoral;
      ctx.beginPath();
      ctx.arc(b.x, b.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawDebris(snap: AsteroidsSnapshot): void {
    const { ctx } = this;
    ctx.fillStyle = PALETTE.paper;
    for (const p of snap.debris) {
      ctx.globalAlpha = Math.max(0, p.ttlSec / p.maxTtlSec);
      ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  private drawHud(snap: AsteroidsSnapshot): void {
    const { ctx, config } = this;
    ctx.fillStyle = PALETTE.paper;
    ctx.font = '700 20px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.textAlign = "left";
    ctx.fillText(String(snap.score).padStart(6, "0"), 24, 34);

    ctx.font = '500 13px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.fillStyle = PALETTE.emeraldBright;
    ctx.textAlign = "center";
    ctx.fillText(
      `HI ${String(snap.highScore).padStart(6, "0")}  |  WAVE ${snap.wave}`,
      config.width / 2,
      30
    );

    // Vector ship life icons
    const iconLimit = Math.min(snap.lives, 8);
    for (let i = 0; i < iconLimit; i++) {
      const ix = 34 + i * 22;
      const iy = 56;
      const verts = getShipHullVertices(ix, iy, -Math.PI / 2, 8);
      ctx.strokeStyle = PALETTE.emeraldBright;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(verts[0]!.x, verts[0]!.y);
      for (let k = 1; k < verts.length; k++) {
        ctx.lineTo(verts[k]!.x, verts[k]!.y);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }

  private drawModal(snap: AsteroidsSnapshot): void {
    const { ctx, config } = this;
    const cx = config.width / 2;
    const cy = config.height / 2;

    let title = "";
    let sub = "";
    if (snap.status === "MENU") {
      title = "ASTEROIDS VECTOR SECTOR";
      sub = "Press SPACE or Click New Flight to Launch";
    } else if (snap.status === "PAUSED") {
      title = "FLIGHT PAUSED";
      sub = "Press P or Click Pause to Resume";
    } else if (snap.status === "GAME_OVER") {
      title = `HULL LOST — FINAL SCORE ${snap.score}`;
      sub = "Press SPACE or Click New Flight to Relaunch";
    }

    ctx.fillStyle = PALETTE.charcoal;
    ctx.fillRect(cx - 235, cy - 42, 470, 84);
    ctx.strokeStyle = PALETTE.emeraldBright;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(cx - 235, cy - 42, 470, 84);

    ctx.textAlign = "center";
    ctx.fillStyle = PALETTE.paper;
    ctx.font = '700 18px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.fillText(title, cx, cy - 8);

    ctx.fillStyle = PALETTE.emeraldBright;
    ctx.font = '400 13px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.fillText(sub, cx, cy + 18);
  }
}
