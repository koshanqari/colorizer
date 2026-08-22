"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { PaintEngine } from "@/lib/engine";
import type { Tool } from "@/lib/types";
import { IconFit, IconMinus, IconPlus } from "./icons";

export type CompareMode = "off" | "split" | "side";

export interface StrokeEvent {
  phase: "start" | "move" | "end";
  /** Image-space pixel coordinates (integers, clamped to the image). */
  x: number;
  y: number;
  /** Previous image-space position — only meaningful on "move". */
  px: number;
  py: number;
  alt: boolean;
  shift: boolean;
}

interface Props {
  engine: PaintEngine;
  /** Bump to re-upload engine.out into the display canvas. */
  version: number;
  /** Changes when a different photo is loaded — triggers a re-fit. */
  imageKey: number;
  tool: Tool;
  brushSize: number;
  compare: CompareMode;
  showMask: boolean;
  activeSlot: number;
  onStroke: (e: StrokeEvent) => void;
}

const MIN_SCALE = 0.05;
const MAX_SCALE = 12;

export default function Stage({
  engine,
  version,
  imageKey,
  tool,
  brushSize,
  compare,
  showMask,
  activeSlot,
  onStroke,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const beforeRef = useRef<HTMLCanvasElement | null>(null);
  const afterRef = useRef<HTMLCanvasElement | null>(null);
  const maskRef = useRef<HTMLCanvasElement | null>(null);

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState({ scale: 1, tx: 0, ty: 0 });
  const [split, setSplit] = useState(0.5);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [pings, setPings] = useState<Array<{ id: number; x: number; y: number }>>([]);

  const drag = useRef<{
    mode: "none" | "paint" | "pan" | "split";
    lastX: number;
    lastY: number;
    imgX: number;
    imgY: number;
  }>({ mode: "none", lastX: 0, lastY: 0, imgX: 0, imgY: 0 });

  const spaceHeld = useRef(false);

  /* ------------------------------------------------------- offscreens */

  useEffect(() => {
    if (!engine.loaded) return;
    const mk = () => {
      const c = document.createElement("canvas");
      c.width = engine.width;
      c.height = engine.height;
      return c;
    };
    beforeRef.current = mk();
    afterRef.current = mk();
    maskRef.current = mk();

    beforeRef.current
      .getContext("2d")
      ?.putImageData(
        new ImageData(
          new Uint8ClampedArray(engine.base),
          engine.width,
          engine.height,
        ),
        0,
        0,
      );
  }, [engine, imageKey]);

  // Push the latest composite into the "after" canvas.
  useEffect(() => {
    const cv = afterRef.current;
    if (!cv || !engine.loaded) return;
    cv.getContext("2d")?.putImageData(
      new ImageData(engine.out, engine.width, engine.height),
      0,
      0,
    );
  }, [engine, version, imageKey]);

  // Rebuild the selection overlay for the active region.
  useEffect(() => {
    const cv = maskRef.current;
    if (!cv || !engine.loaded || !showMask) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    const w = engine.width;
    const h = engine.height;
    const img = ctx.createImageData(w, h);
    const d = img.data;
    const owner = engine.owner;
    const cov = engine.coverage;

    for (let i = 0; i < w * h; i++) {
      if (owner[i] !== activeSlot) continue;
      const p = i * 4;
      d[p] = 200;
      d[p + 1] = 162;
      d[p + 2] = 74;
      d[p + 3] = cov[i] * 0.42;
    }
    ctx.putImageData(img, 0, 0);
  }, [engine, version, imageKey, showMask, activeSlot]);

  /* ------------------------------------------------------------ sizing */

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      setSize({ w: el.clientWidth, h: el.clientHeight });
    });
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fit = useCallback(() => {
    if (!engine.loaded || size.w === 0 || size.h === 0) return;
    const pad = 48;
    const s = Math.min(
      (size.w - pad) / engine.width,
      (size.h - pad) / engine.height,
    );
    const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, s));
    setView({
      scale,
      tx: (size.w - engine.width * scale) / 2,
      ty: (size.h - engine.height * scale) / 2,
    });
  }, [engine, size.w, size.h]);

  useEffect(() => {
    fit();
  }, [fit, imageKey]);

  /* ------------------------------------------------------------- draw */

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !engine.loaded || size.w === 0) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (cv.width !== Math.round(size.w * dpr) || cv.height !== Math.round(size.h * dpr)) {
      cv.width = Math.round(size.w * dpr);
      cv.height = Math.round(size.h * dpr);
    }

    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const before = beforeRef.current;
    const after = afterRef.current;
    if (!before || !after) return;

    const shadow = () => {
      ctx.shadowColor = "rgba(0,0,0,0.6)";
      ctx.shadowBlur = 28;
      ctx.shadowOffsetY = 10;
    };
    const noShadow = () => {
      ctx.shadowColor = "transparent";
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
    };

    if (compare === "side") {
      const gap = 14;
      const half = (size.w - gap) / 2;
      const s = Math.min(
        (half - 28) / engine.width,
        (size.h - 76) / engine.height,
      );
      const dw = engine.width * s;
      const dh = engine.height * s;
      const y = (size.h - dh) / 2;

      shadow();
      ctx.drawImage(before, (half - dw) / 2, y, dw, dh);
      ctx.drawImage(after, half + gap + (half - dw) / 2, y, dw, dh);
      noShadow();
      return;
    }

    const { scale, tx, ty } = view;

    shadow();
    ctx.save();
    ctx.translate(tx, ty);
    ctx.scale(scale, scale);
    ctx.drawImage(compare === "split" ? before : after, 0, 0);
    ctx.restore();
    noShadow();

    if (compare === "split") {
      const sx = split * size.w;
      ctx.save();
      ctx.beginPath();
      ctx.rect(sx, 0, size.w - sx, size.h);
      ctx.clip();
      ctx.translate(tx, ty);
      ctx.scale(scale, scale);
      ctx.drawImage(after, 0, 0);
      ctx.restore();

      ctx.fillStyle = "#EDE9E1";
      ctx.fillRect(sx - 0.5, 0, 1, size.h);
      return;
    }

    if (showMask && maskRef.current) {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.scale(scale, scale);
      ctx.drawImage(maskRef.current, 0, 0);
      ctx.restore();
    }
  }, [engine, version, size, view, compare, split, showMask, imageKey, activeSlot]);

  /* ----------------------------------------------------------- helpers */

  const toImage = useCallback(
    (clientX: number, clientY: number) => {
      const el = canvasRef.current;
      if (!el) return { x: 0, y: 0, inside: false };
      const r = el.getBoundingClientRect();
      const x = (clientX - r.left - view.tx) / view.scale;
      const y = (clientY - r.top - view.ty) / view.scale;
      const inside = x >= 0 && y >= 0 && x < engine.width && y < engine.height;
      return {
        x: Math.max(0, Math.min(engine.width - 1, Math.round(x))),
        y: Math.max(0, Math.min(engine.height - 1, Math.round(y))),
        inside,
      };
    },
    [view, engine.width, engine.height],
  );

  const zoomAt = useCallback(
    (clientX: number, clientY: number, factor: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const cx = clientX - r.left;
      const cy = clientY - r.top;
      setView((v) => {
        const next = Math.max(MIN_SCALE, Math.min(MAX_SCALE, v.scale * factor));
        const k = next / v.scale;
        return { scale: next, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k };
      });
    },
    [],
  );

  const zoomCenter = useCallback(
    (factor: number) => {
      const el = canvasRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      zoomAt(r.left + r.width / 2, r.top + r.height / 2, factor);
    },
    [zoomAt],
  );

  /* ------------------------------------------------------------ wheel */

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (compare === "side") return;
      e.preventDefault();
      if (e.shiftKey && !e.ctrlKey) {
        setView((v) => ({ ...v, tx: v.tx - e.deltaY, ty: v.ty }));
        return;
      }
      const factor = Math.exp(-e.deltaY * 0.0016);
      zoomAt(e.clientX, e.clientY, factor);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, compare]);

  /* -------------------------------------------------------- space pan */

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceHeld.current = true;
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === "Space") spaceHeld.current = false;
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  /* ----------------------------------------------------------- pointer */

  const onPointerDown = (e: React.PointerEvent) => {
    const el = canvasRef.current;
    if (!el) return;
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current.lastX = e.clientX;
    drag.current.lastY = e.clientY;

    const panning =
      tool === "pan" ||
      spaceHeld.current ||
      e.button === 1 ||
      compare !== "off";

    if (panning) {
      drag.current.mode = compare === "side" ? "none" : "pan";
      return;
    }

    const { x, y, inside } = toImage(e.clientX, e.clientY);
    if (!inside) {
      drag.current.mode = "pan";
      return;
    }

    drag.current.mode = "paint";
    drag.current.imgX = x;
    drag.current.imgY = y;

    if (tool === "wand") {
      const r = el.getBoundingClientRect();
      const id = version * 1000 + pings.length;
      setPings((p) => [
        ...p.slice(-3),
        { id, x: e.clientX - r.left, y: e.clientY - r.top },
      ]);
      window.setTimeout(() => {
        setPings((p) => p.filter((q) => q.id !== id));
      }, 640);
    }

    onStroke({
      phase: "start",
      x,
      y,
      px: x,
      py: y,
      alt: e.altKey,
      shift: e.shiftKey,
    });
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const el = canvasRef.current;
    if (el && compare === "off" && (tool === "brush" || tool === "eraser")) {
      const r = el.getBoundingClientRect();
      setCursor({ x: e.clientX - r.left, y: e.clientY - r.top });
    }

    const d = drag.current;
    if (d.mode === "none") return;

    if (d.mode === "pan") {
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      setView((v) => ({ ...v, tx: v.tx + dx, ty: v.ty + dy }));
      return;
    }

    if (d.mode === "paint") {
      const { x, y } = toImage(e.clientX, e.clientY);
      if (x === d.imgX && y === d.imgY) return;
      onStroke({
        phase: "move",
        x,
        y,
        px: d.imgX,
        py: d.imgY,
        alt: e.altKey,
        shift: e.shiftKey,
      });
      d.imgX = x;
      d.imgY = y;
    }
  };

  const endStroke = (e: React.PointerEvent) => {
    const d = drag.current;
    if (d.mode === "paint") {
      onStroke({
        phase: "end",
        x: d.imgX,
        y: d.imgY,
        px: d.imgX,
        py: d.imgY,
        alt: e.altKey,
        shift: e.shiftKey,
      });
    }
    d.mode = "none";
  };

  /* ----------------------------------------------------- split handle */

  const onSplitDown = (e: React.PointerEvent) => {
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    const move = (ev: PointerEvent) => {
      const el = canvasRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      setSplit(Math.max(0.02, Math.min(0.98, (ev.clientX - r.left) / r.width)));
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };

  /* ------------------------------------------------------------ render */

  const cursorStyle =
    compare !== "off"
      ? "default"
      : tool === "pan"
        ? "grab"
        : tool === "wand"
          ? "crosshair"
          : "none";

  const brushPx = brushSize * view.scale * 2;

  return (
    <div
      ref={wrapRef}
      className="relative h-full w-full overflow-hidden bg-stage blueprint"
      onPointerLeave={() => setCursor(null)}
    >
      <canvas
        ref={canvasRef}
        className="absolute inset-0 h-full w-full touch-none"
        style={{ cursor: cursorStyle }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endStroke}
        onPointerCancel={endStroke}
      />

      {/* brush ring */}
      {cursor && (tool === "brush" || tool === "eraser") && compare === "off" && (
        <div
          className="pointer-events-none absolute rounded-full"
          style={{
            left: cursor.x,
            top: cursor.y,
            width: brushPx,
            height: brushPx,
            transform: "translate(-50%, -50%)",
            border:
              tool === "brush"
                ? "1px solid rgba(200,162,74,0.9)"
                : "1px dashed rgba(237,233,225,0.75)",
            boxShadow: "0 0 0 1px rgba(0,0,0,0.55)",
          }}
        />
      )}

      {/* wand pings */}
      {pings.map((p) => (
        <span key={p.id} className="wand-ping" style={{ left: p.x, top: p.y }} />
      ))}

      {/* split handle */}
      {compare === "split" && (
        <div
          onPointerDown={onSplitDown}
          className="absolute top-0 z-20 flex h-full w-8 cursor-ew-resize items-center justify-center"
          style={{ left: `calc(${split * 100}% - 16px)` }}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-full border border-line-strong bg-panel shadow-lg">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.4" className="text-ink">
              <path d="M9.5 7.5 5 12l4.5 4.5M14.5 7.5 19 12l-4.5 4.5" />
            </svg>
          </div>
        </div>
      )}

      {/* compare labels */}
      {compare !== "off" && (
        <div
          className={`pointer-events-none absolute inset-x-0 top-4 z-10 flex gap-6 ${
            compare === "side" ? "justify-around" : "justify-center"
          }`}
        >
          <span className="label rounded-full bg-panel/85 px-3 py-1.5 text-ink-dim backdrop-blur">
            Before
          </span>
          <span className="label rounded-full bg-panel/85 px-3 py-1.5 text-brass backdrop-blur">
            After
          </span>
        </div>
      )}

      {/* zoom controls */}
      {compare !== "side" && (
        <div className="glassbar absolute bottom-4 left-4 z-10 flex items-center gap-0.5 rounded-full border border-line p-1">
          <button
            onClick={() => zoomCenter(1 / 1.3)}
            className="focus-brass rounded-full p-2 text-ink-dim transition hover:bg-raised hover:text-ink"
            aria-label="Zoom out"
          >
            <IconMinus size={15} />
          </button>
          <span className="readout w-14 text-center text-[10px] text-ink-dim">
            {Math.round(view.scale * 100)}%
          </span>
          <button
            onClick={() => zoomCenter(1.3)}
            className="focus-brass rounded-full p-2 text-ink-dim transition hover:bg-raised hover:text-ink"
            aria-label="Zoom in"
          >
            <IconPlus size={15} />
          </button>
          <div className="mx-1 h-4 w-px bg-line" />
          <button
            onClick={fit}
            className="focus-brass rounded-full p-2 text-ink-dim transition hover:bg-raised hover:text-ink"
            aria-label="Fit to screen"
            title="Fit to screen"
          >
            <IconFit size={15} />
          </button>
        </div>
      )}
    </div>
  );
}
