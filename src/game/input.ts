// Keyboard and mouse (BRIEF §7; the old LootLine scheme rebuilt fresh, src/game/controller.ts). Keys are read by `code`,
// so the keyboard layout does not matter, and every action can be rebound in Settings (src/game/settings.ts). Mouse
// buttons read as "Mouse0" (left: shoot) and "Mouse2" (right: aim). Mouse look uses pointer lock, or a drag when the
// browser refuses the lock.
export type Action = "forward" | "back" | "left" | "right" | "sprint" | "jump" | "crouch" | "roll" | "view"
  | "interact" | "repair" | "melee" | "reload" | "shoot" | "aim" | "summon" | "sabotage" | "threat" | "topdown" | "wheel";

export const DEFAULT_BINDS: Record<Action, string> = {
  forward: "KeyW", back: "KeyS", left: "KeyA", right: "KeyD", sprint: "ShiftLeft", jump: "Space", crouch: "KeyC",
  roll: "AltLeft", view: "KeyV", interact: "KeyE", repair: "KeyR", melee: "KeyF", reload: "KeyR", shoot: "Mouse0", aim: "Mouse2",
  summon: "KeyQ", sabotage: "KeyX", threat: "KeyT", topdown: "KeyM", wheel: "Tab",
};

export const ACTION_LABELS: Record<Action, string> = {
  forward: "Move forward", back: "Move back", left: "Move left", right: "Move right", sprint: "Sprint", jump: "Jump",
  crouch: "Crouch · hold: prone · sprinting: slide", roll: "Dodge roll", view: "First / third person",
  interact: "Drag Line (hold) · Tie Knot", repair: "Repair Line", melee: "Dagger strike", reload: "Reload (when no cut is near)",
  shoot: "Shoot", aim: "Aim",
  summon: "Summon a guard at a knot", sabotage: "Sabotage an obelisk (hold)", threat: "Threat Sense", topdown: "Overview of the village (hold)",
  wheel: "Command wheel (hold, aim with the mouse, release)",
};

/** A readable name for a key code. */
export function keyName(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  const m: Record<string, string> = { Mouse0: "LMB", Mouse1: "MMB", Mouse2: "RMB", ShiftLeft: "Shift", ShiftRight: "R-Shift", ControlLeft: "Ctrl",
    AltLeft: "Alt", AltRight: "R-Alt", Space: "Space", Tab: "Tab", Escape: "Esc", ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→" };
  return m[code] ?? code;
}

export interface Input {
  /** -1..1 on each axis: x right, y forward. */
  move(): { x: number; y: number };
  held(code: string): boolean;
  /** True once per press (consumed when read). */
  pressed(code: string): boolean;
  /** By action, through the bindings. */
  down(a: Action): boolean;
  hit(a: Action): boolean;
  /** Mouse movement since the last call, in pixels. */
  takeLook(): { dx: number; dy: number };
  locked(): boolean;
  lock(): void;
  unlock(): void;
  setBinds(b: Record<Action, string>): void;
  /** Listen for the next key or button (Settings → rebind). */
  capture(fn: (code: string) => void): void;
  /** Forget everything held (menus opening). */
  clear(): void;
  /** Test hook: hold or release a key by its code (KeyW, ShiftLeft, Space, Mouse0). */
  set(code: string, down: boolean): void;
}

export function createInput(canvas: HTMLCanvasElement, onUnlock: () => void): Input {
  const down = new Set<string>(), hits = new Set<string>();
  let dx = 0, dy = 0, dragging = false;
  let binds: Record<Action, string> = { ...DEFAULT_BINDS };
  let catcher: ((code: string) => void) | null = null;
  const press = (code: string) => {
    if (catcher) { const c = catcher; catcher = null; c(code); return; }
    if (!down.has(code)) hits.add(code); down.add(code);
  };
  addEventListener("keydown", (e) => {
    if ((e.target as HTMLElement)?.tagName === "INPUT") return;
    press(e.code);
    if (["Space", "ArrowUp", "ArrowDown", "Tab", "AltLeft", "AltRight"].includes(e.code)) e.preventDefault();
  });
  addEventListener("keyup", (e) => { down.delete(e.code); if (e.code.startsWith("Alt")) e.preventDefault(); });
  addEventListener("blur", () => down.clear());
  addEventListener("mousemove", (e) => {
    if (document.pointerLockElement === canvas || dragging) { dx += e.movementX; dy += e.movementY; }
  });
  canvas.addEventListener("mousedown", (e) => { dragging = document.pointerLockElement !== canvas && e.button === 0 && !e.shiftKey; press(`Mouse${e.button}`); });
  addEventListener("mouseup", (e) => { dragging = false; down.delete(`Mouse${e.button}`); });
  canvas.addEventListener("contextmenu", (e) => e.preventDefault());
  document.addEventListener("pointerlockchange", () => { if (document.pointerLockElement !== canvas) { down.clear(); onUnlock(); } });
  const has = (...c: string[]) => c.some((k) => down.has(k));
  return {
    move() {
      const x = (has(binds.right, "ArrowRight") ? 1 : 0) - (has(binds.left, "ArrowLeft") ? 1 : 0);
      const y = (has(binds.forward, "ArrowUp") ? 1 : 0) - (has(binds.back, "ArrowDown") ? 1 : 0);
      const n = Math.hypot(x, y) || 1;
      return { x: x / n, y: y / n };
    },
    held: (code) => down.has(code),
    pressed(code) { const h = hits.has(code); hits.delete(code); return h; },
    down: (a) => down.has(binds[a]) || (a === "sprint" && down.has("ShiftRight")),
    hit(a) { const c = binds[a]; const h = hits.has(c); hits.delete(c); return h; },
    takeLook() { const r = { dx, dy }; dx = dy = 0; return r; },
    locked: () => document.pointerLockElement === canvas,
    lock() {
      // Some browsers return a promise that rejects (e.g. inside a frame); drag-to-look still works then.
      try { const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined; p?.catch?.(() => {}); } catch { /* drag fallback */ }
    },
    unlock() { if (document.pointerLockElement) document.exitPointerLock(); },
    setBinds(b) { binds = { ...DEFAULT_BINDS, ...b }; },
    capture(fn) { catcher = fn; },
    clear() { down.clear(); hits.clear(); dx = dy = 0; },
    set(code, d) { if (d) press(code); else down.delete(code); },
  };
}
