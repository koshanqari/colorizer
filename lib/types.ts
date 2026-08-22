export type RegionRole = "body" | "trim" | "roof" | "door" | "window" | "accent";

export interface Region {
  id: string;
  /** Stable index into the engine's owner map. Never reused while alive. */
  slot: number;
  name: string;
  role: RegionRole;
  visible: boolean;
  /** 0..1 — how fully the new colour replaces the original. */
  intensity: number;
}

export interface Scheme {
  id: string;
  name: string;
  /** regionId -> hex */
  colors: Record<string, string>;
}

export type Tool = "wand" | "brush" | "eraser" | "pan";

export interface Bbox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
