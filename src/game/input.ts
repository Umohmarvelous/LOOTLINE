// Keyboard and mouse for the walking skeleton (BRIEF §7): WASD move, mouse look (pointer lock, or drag when the
// browser refuses the lock), Shift sprint, Space dodge-roll, Esc pause. Keys are read by `code`, so the layout of the
// keyboard does not matter.
export interface Input {
  /** -1..1 on each axis: x right, y forward. */
  move(): { x: number; y: number };
  sprint(): boolean;
  /** True once per Space press. */
  takeRoll(): boolean;
  /** Mouse movement since the last call, in pixels. */
  takeLook(): { dx: number; dy: number };
  locked(): boolean;
  lock(): void;
  /** Test hook: hold or release a key by its code (KeyW, ShiftLeft, Space). */
  set(code: string, down: boolean): void;
}

export function createInput(canvas: HTMLCanvasElement, onUnlock: () => void): Input {
  const down = new Set<string>();
  let roll = false, dx = 0, dy = 0, dragging = false;
  addEventListener("keydown", (e) => {
    if (e.code === "Space" && !down.has("Space")) roll = true;
    down.add(e.code);
    if (["Space", "ArrowUp", "ArrowDown"].includes(e.code)) e.preventDefault();
  });
  addEventListener("keyup", (e) => down.delete(e.code));
  addEventListener("blur", () => down.clear());
  addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === canvas || dragging) { dx += e.movementX; dy += e.movementY; }
  });
  canvas.addEventListener("mousedown", () => { dragging = document.pointerLockElement !== canvas; });
  addEventListener("mouseup", () => { dragging = false; });
  document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement !== canvas) onUnlock(); });
  const has = (...c: string[]) => c.some((k) => down.has(k));
  return {
    move() {
      const x = (has("KeyD", "ArrowRight") ? 1 : 0) - (has("KeyA", "ArrowLeft") ? 1 : 0);
      const y = (has("KeyW", "ArrowUp") ? 1 : 0) - (has("KeyS", "ArrowDown") ? 1 : 0);
      const n = Math.hypot(x, y) || 1;
      return { x: x / n, y: y / n };
    },
    sprint: () => has("ShiftLeft", "ShiftRight"),
    takeRoll() { const r = roll; roll = false; return r; },
    takeLook() { const r = { dx, dy }; dx = dy = 0; return r; },
    locked: () => document.pointerLockElement === canvas,
    lock() {
      // Some browsers return a promise that rejects (e.g. inside a frame); drag-to-look still works then.
      try { const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* drag fallback */ }
    },
    set(code, d) { if (d) { if (code === "Space" && !down.has(code)) roll = true; down.add(code); } else down.delete(code); },
  };
}
