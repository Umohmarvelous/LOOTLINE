// The hook headless Chrome drives (tools/shoot.mjs): no animation loop, every frame is stepped by the driver.
export interface CaptureApi {
  ready: boolean;
  /** Render the view at time t (seconds) with optional per-shot settings. */
  frame(t: number, opts?: Record<string, unknown>): void;
  info(): Record<string, unknown>;
}

declare global {
  interface Window { __cap?: CaptureApi }
}

export function exposeCapture(api: Omit<CaptureApi, "ready">): void {
  window.__cap = { ready: true, ...api };
}

/** Small caption box drawn over the canvas (it shows in screenshots and clips). */
export function caption(html: string, where: "bl" | "tl" | "bc" = "bl"): HTMLDivElement {
  let el = document.getElementById("cap") as HTMLDivElement | null;
  if (!el) {
    el = document.createElement("div");
    el.id = "cap";
    document.body.appendChild(el);
  }
  const pos = where === "tl" ? "top:28px;left:32px" : where === "bc" ? "bottom:40px;left:50%;transform:translateX(-50%);text-align:center" : "bottom:32px;left:32px";
  el.style.cssText = `position:fixed;${pos};color:#f3e9d8;font:600 22px/1.35 system-ui,Helvetica,sans-serif;text-shadow:0 2px 6px #000a;pointer-events:none;max-width:70vw`;
  el.innerHTML = html;
  return el;
}
