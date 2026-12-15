import { AsteroidsAudio } from "./audio";
import { AsteroidsEngine } from "./engine";
import { AsteroidsInputController } from "./input";
import { AsteroidsRenderer } from "./renderer";

function bootstrap(): void {
  const canvas = document.getElementById(
    "asteroids-canvas"
  ) as HTMLCanvasElement | null;
  const startBtn = document.getElementById("start-btn") as HTMLButtonElement | null;
  const pauseBtn = document.getElementById("pause-btn") as HTMLButtonElement | null;
  const soundBtn = document.getElementById("sound-btn") as HTMLButtonElement | null;
  const telemetry = document.getElementById("telemetry");

  if (!canvas) {
    throw new Error("Missing #asteroids-canvas element");
  }

  const engine = new AsteroidsEngine();
  const audio = new AsteroidsAudio();
  const renderer = new AsteroidsRenderer(canvas, engine.getConfig());
  const input = new AsteroidsInputController(() => engine.togglePause());

  engine.onEvent((ev) => {
    switch (ev.type) {
      case "FIRE":
        audio.playLaser();
        break;
      case "THRUST_PULSE":
        audio.playThrustPulse();
        break;
      case "ASTEROID_SPLIT":
        audio.playExplosion(ev.size);
        break;
      case "SAUCER_DESTROYED":
        audio.playExplosion("MEDIUM");
        break;
      case "SHIP_DESTROYED":
        audio.playExplosion("LARGE");
        break;
      case "HYPERSPACE":
        audio.playHyperspace();
        break;
      case "EXTRA_LIFE":
        audio.playExtraLife();
        break;
    }
  });

  startBtn?.addEventListener("click", () => {
    engine.startNewGame();
  });

  pauseBtn?.addEventListener("click", () => {
    engine.togglePause();
  });

  soundBtn?.addEventListener("click", () => {
    const on = audio.toggle();
    soundBtn.textContent = `Audio: ${on ? "On" : "Off"}`;
  });

  let prevTime = performance.now();

  const frame = (now: number): void => {
    const dt = (now - prevTime) / 1000;
    prevTime = now;

    engine.advanceFrame(dt, input.readInput());
    const snap = engine.getSnapshot();
    renderer.render(snap);

    if (telemetry) {
      const v = Math.round(Math.hypot(snap.ship.vx, snap.ship.vy));
      telemetry.textContent = `120 Hz Vector Physics | Drift: ${v} px/s | Rocks: ${snap.asteroids.length}`;
    }

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

if (typeof window !== "undefined" && typeof document !== "undefined") {
  bootstrap();
}
