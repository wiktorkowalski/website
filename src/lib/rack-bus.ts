// How rack devices talk to each other in the browser: the KVM console and the switch send,
// the servers and the tape listen.

export interface ServerCmd {
  /** Project id (file name without .md), or "all". */
  id: string;
  open: boolean;
  /** Scroll the server into view. */
  reveal?: boolean;
}

export interface SeekCmd {
  /** Absolute month (see timeline.ts), or one end of the tape. */
  to: number | "now" | "start";
  reveal?: boolean;
}

interface RackEvents {
  "rack:server": ServerCmd;
  "rack:seek": SeekCmd;
}

export const send = <K extends keyof RackEvents>(type: K, detail: RackEvents[K]) =>
  document.dispatchEvent(new CustomEvent(type, { detail }));

export const listen = <K extends keyof RackEvents>(type: K, fn: (detail: RackEvents[K]) => void) =>
  document.addEventListener(type, (e) => fn((e as CustomEvent<RackEvents[K]>).detail));

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export const reveal = (el: Element, block: ScrollLogicalPosition = "center") =>
  el.scrollIntoView({ behavior: calm() ? "auto" : "smooth", block });
