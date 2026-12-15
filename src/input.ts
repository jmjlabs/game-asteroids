import type { ShipInput } from "./types";

export class AsteroidsInputController {
  private readonly pressed = new Set<string>();

  constructor(onTogglePause: () => void) {
    window.addEventListener("keydown", (e) => {
      if (
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(
          e.code
        )
      ) {
        e.preventDefault();
      }
      if (e.code === "KeyP" && !e.repeat) {
        onTogglePause();
        return;
      }
      this.pressed.add(e.code);
    });

    window.addEventListener("keyup", (e) => {
      this.pressed.delete(e.code);
    });
  }

  public readInput(): ShipInput {
    let rotateAxis = 0;
    if (this.pressed.has("ArrowLeft") || this.pressed.has("KeyA")) {
      rotateAxis -= 1;
    }
    if (this.pressed.has("ArrowRight") || this.pressed.has("KeyD")) {
      rotateAxis += 1;
    }

    const thrust = this.pressed.has("ArrowUp") || this.pressed.has("KeyW");
    const fire = this.pressed.has("Space");
    const hyperspace =
      this.pressed.has("ShiftLeft") ||
      this.pressed.has("ShiftRight") ||
      this.pressed.has("KeyH");

    return { rotateAxis, thrust, fire, hyperspace };
  }
}
