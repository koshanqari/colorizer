"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MAX_DIM, MAX_SLOTS, PaintEngine, type RenderRegion } from "@/lib/engine";
import {
  DESIGNER_SCHEMES,
  ROLE_DEFAULT_COLOR,
  ROLE_LABEL,
  type DesignerScheme,
} from "@/lib/palettes";
import { drawSampleHouse } from "@/lib/sample";
import type { Bbox, Region, RegionRole, Scheme, Tool } from "@/lib/types";
import Dropzone from "./Dropzone";
import Inspector from "./Inspector";
import Stage, { type CompareMode, type StrokeEvent } from "./Stage";
import ToolRail from "./ToolRail";
import {
  IconDownload,
  IconEye,
  IconGrid,
  IconSplit,
  IconUpload,
  IconX,
} from "./icons";

/* ------------------------------------------------------------------ setup */

const DEFAULT_REGIONS: Array<Omit<Region, "id">> = [
  { slot: 0, name: "Walls", role: "body", visible: true, intensity: 1 },
  { slot: 1, name: "Roof", role: "roof", visible: true, intensity: 1 },
  { slot: 2, name: "Trim", role: "trim", visible: true, intensity: 1 },
  { slot: 3, name: "Windows", role: "window", visible: true, intensity: 0.8 },
  { slot: 4, name: "Front door", role: "door", visible: true, intensity: 1 },
];

function makeDefaults(): { regions: Region[]; scheme: Scheme } {
  const regions = DEFAULT_REGIONS.map((r) => ({
    ...r,
    id: r.name.toLowerCase().replace(/\s+/g, "-"),
  }));
  const colors: Record<string, string> = {};
  for (const r of regions) colors[r.id] = ROLE_DEFAULT_COLOR[r.role];
  return { regions, scheme: { id: "s1", name: "Scheme A", colors } };
}

interface Snap {
  mask: ReturnType<PaintEngine["snapshot"]>;
  regions: Region[];
  schemes: Scheme[];
  activeScheme: number;
}

const SCHEME_LETTERS = "ABCDEFGH";

function download(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.rel = "noopener";
    // Firefox only honours a programmatic download click if the anchor is
    // actually in the document; Chrome tolerates a detached one.
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, "image/png");
}

/* ------------------------------------------------------------- component */

export default function Studio() {
  const engineRef = useRef<PaintEngine>(null as unknown as PaintEngine);
  if (engineRef.current === null) engineRef.current = new PaintEngine();
  const engine = engineRef.current;

  const [hasImage, setHasImage] = useState(false);
  const [busy, setBusy] = useState(false);
  const [imageKey, setImageKey] = useState(0);
  const [version, setVersion] = useState(0);
  const [fileName, setFileName] = useState("untitled");

  const initial = useMemo(makeDefaults, []);
  const [regions, setRegions] = useState<Region[]>(initial.regions);
  const [schemes, setSchemes] = useState<Scheme[]>([initial.scheme]);
  const [activeScheme, setActiveScheme] = useState(0);
  const [activeId, setActiveId] = useState(initial.regions[0].id);

  const [tool, setTool] = useState<Tool>("wand");
  const [tolerance, setTolerance] = useState(20);
  const [feather, setFeather] = useState(1);
  const [contiguous, setContiguous] = useState(true);
  const [brushSize, setBrushSize] = useState(28);
  const [hardness, setHardness] = useState(0.7);

  const [compare, setCompare] = useState<CompareMode>("off");
  const [showMask, setShowMask] = useState(false);
  const [pixelCounts, setPixelCounts] = useState<Record<string, number>>({});
  const [exportOpen, setExportOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Mirrors so callbacks always see current values without re-subscribing.
  const regionsRef = useRef(regions);
  regionsRef.current = regions;
  const schemesRef = useRef(schemes);
  schemesRef.current = schemes;
  const activeSchemeRef = useRef(activeScheme);
  activeSchemeRef.current = activeScheme;

  const past = useRef<Snap[]>([]);
  const future = useRef<Snap[]>([]);
  const pending = useRef<Snap | null>(null);
  const wandSeed = useRef<{ x: number; y: number; subtract: boolean } | null>(null);
  const [histTick, setHistTick] = useState(0);

  const fileInput = useRef<HTMLInputElement>(null);

  const activeRegion = regions.find((r) => r.id === activeId) ?? regions[0];
  const colors = schemes[activeScheme]?.colors ?? {};

  const flashToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 2200);
  }, []);

  /* ------------------------------------------------------------- render */

  const doRender = useCallback(
    (rs: Region[], cols: Record<string, string>, limit?: Bbox | null) => {
      const rr: RenderRegion[] = rs.map((r) => ({
        slot: r.slot,
        color: cols[r.id] ?? "#cccccc",
        intensity: r.intensity,
        visible: r.visible,
      }));
      engine.render(rr, limit);
      setVersion((v) => v + 1);
    },
    [engine],
  );

  const renderCurrent = useCallback(
    (limit?: Bbox | null) => {
      const s = schemesRef.current[activeSchemeRef.current];
      doRender(regionsRef.current, s?.colors ?? {}, limit);
    },
    [doRender],
  );

  /* ------------------------------------------------------------ history */

  const capture = useCallback(
    (): Snap => ({
      mask: engine.snapshot(),
      regions: regionsRef.current.map((r) => ({ ...r })),
      schemes: schemesRef.current.map((s) => ({ ...s, colors: { ...s.colors } })),
      activeScheme: activeSchemeRef.current,
    }),
    [engine],
  );

  const commitEdit = useCallback(() => {
    if (!pending.current) return;
    past.current.push(pending.current);
    if (past.current.length > 40) past.current.shift();
    future.current = [];
    pending.current = null;
    setHistTick((t) => t + 1);
  }, []);

  /** Close any live magic-wand session, folding it into history. */
  const endWand = useCallback(() => {
    if (!wandSeed.current) return;
    wandSeed.current = null;
    commitEdit();
  }, [commitEdit]);

  const beginEdit = useCallback(() => {
    endWand();
    if (!pending.current) pending.current = capture();
  }, [capture, endWand]);

  const applySnap = useCallback(
    (s: Snap) => {
      engine.restore(s.mask);
      setRegions(s.regions);
      setSchemes(s.schemes);
      setActiveScheme(s.activeScheme);
      regionsRef.current = s.regions;
      schemesRef.current = s.schemes;
      activeSchemeRef.current = s.activeScheme;
      doRender(s.regions, s.schemes[s.activeScheme]?.colors ?? {}, null);
    },
    [engine, doRender],
  );

  const undo = useCallback(() => {
    endWand();
    if (pending.current) commitEdit();
    const prev = past.current.pop();
    if (!prev) return;
    future.current.push(capture());
    applySnap(prev);
    setHistTick((t) => t + 1);
  }, [applySnap, capture, commitEdit, endWand]);

  const redo = useCallback(() => {
    endWand();
    const next = future.current.pop();
    if (!next) return;
    past.current.push(capture());
    applySnap(next);
    setHistTick((t) => t + 1);
  }, [applySnap, capture, endWand]);

  /* --------------------------------------------------------- load image */

  const loadFromCanvas = useCallback(
    (src: HTMLCanvasElement | HTMLImageElement | ImageBitmap, name: string) => {
      const sw = "naturalWidth" in src ? src.naturalWidth : src.width;
      const sh = "naturalHeight" in src ? src.naturalHeight : src.height;
      if (!sw || !sh) return;

      const scale = Math.min(1, MAX_DIM / Math.max(sw, sh));
      const w = Math.max(1, Math.round(sw * scale));
      const h = Math.max(1, Math.round(sh * scale));

      const cv = document.createElement("canvas");
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(src as CanvasImageSource, 0, 0, w, h);

      engine.load(ctx.getImageData(0, 0, w, h));

      const fresh = makeDefaults();
      past.current = [];
      future.current = [];
      pending.current = null;
      wandSeed.current = null;

      setRegions(fresh.regions);
      setSchemes([fresh.scheme]);
      setActiveScheme(0);
      setActiveId(fresh.regions[0].id);
      regionsRef.current = fresh.regions;
      schemesRef.current = [fresh.scheme];
      activeSchemeRef.current = 0;

      setFileName(name);
      setHasImage(true);
      setCompare("off");
      setImageKey((k) => k + 1);
      doRender(fresh.regions, fresh.scheme.colors, null);
      setHistTick((t) => t + 1);
    },
    [engine, doRender],
  );

  const onFile = useCallback(
    (file: File) => {
      setBusy(true);
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        loadFromCanvas(img, file.name.replace(/\.[^.]+$/, "") || "photo");
        URL.revokeObjectURL(url);
        setBusy(false);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setBusy(false);
        flashToast("That file could not be read as an image.");
      };
      img.src = url;
    },
    [loadFromCanvas, flashToast],
  );

  const onSample = useCallback(() => {
    setBusy(true);
    // Defer so the button's pressed state paints before we block on drawing.
    window.setTimeout(() => {
      loadFromCanvas(drawSampleHouse(), "demo-house");
      setBusy(false);
    }, 10);
  }, [loadFromCanvas]);

  /* -------------------------------------------------------------- tools */

  const runWand = useCallback(
    (x: number, y: number, subtract: boolean) => {
      if (!activeRegion) return;
      const box = engine.wand(x, y, {
        slot: activeRegion.slot,
        tolerance,
        contiguous,
        feather,
        mode: subtract ? "subtract" : "add",
      });
      renderCurrent(box ? null : null);
      if (!box) flashToast("Nothing matched there — try a higher tolerance.");
    },
    [engine, activeRegion, tolerance, contiguous, feather, renderCurrent, flashToast],
  );

  const onStroke = useCallback(
    (e: StrokeEvent) => {
      if (!activeRegion || compare !== "off") return;

      if (tool === "wand") {
        if (e.phase !== "start") return;
        beginEdit();
        wandSeed.current = { x: e.x, y: e.y, subtract: e.alt };
        runWand(e.x, e.y, e.alt);
        return;
      }

      if (tool === "brush" || tool === "eraser") {
        const subtract = tool === "eraser" ? !e.alt : e.alt;
        if (e.phase === "start") beginEdit();
        if (e.phase === "end") {
          commitEdit();
          return;
        }
        engine.stampLine(e.px, e.py, e.x, e.y, {
          slot: activeRegion.slot,
          radius: brushSize,
          hardness,
          mode: subtract ? "subtract" : "add",
        });
        renderCurrent(null);
      }
    },
    [
      activeRegion,
      tool,
      compare,
      brushSize,
      hardness,
      engine,
      beginEdit,
      commitEdit,
      renderCurrent,
      runWand,
    ],
  );

  /** Re-run the live wand fill when tolerance/feather/contiguity changes. */
  const refreshWand = useCallback(
    (next: { tolerance?: number; feather?: number; contiguous?: boolean }) => {
      const seed = wandSeed.current;
      const before = pending.current;
      if (!seed || !before || !activeRegion) return;
      engine.restore(before.mask);
      engine.wand(seed.x, seed.y, {
        slot: activeRegion.slot,
        tolerance: next.tolerance ?? tolerance,
        contiguous: next.contiguous ?? contiguous,
        feather: next.feather ?? feather,
        mode: seed.subtract ? "subtract" : "add",
      });
      renderCurrent(null);
    },
    [engine, activeRegion, tolerance, contiguous, feather, renderCurrent],
  );

  /* --------------------------------------------------------- region ops */

  const selectRegion = useCallback(
    (id: string) => {
      endWand();
      setActiveId(id);
    },
    [endWand],
  );

  const setColor = useCallback(
    (id: string, hex: string) => {
      beginEdit();
      setSchemes((prev) => {
        const next = prev.map((s, i) =>
          i === activeSchemeRef.current
            ? { ...s, colors: { ...s.colors, [id]: hex } }
            : s,
        );
        schemesRef.current = next;
        const r = regionsRef.current.find((x) => x.id === id);
        doRender(
          regionsRef.current,
          next[activeSchemeRef.current].colors,
          r ? engine.bboxOf(r.slot) : null,
        );
        return next;
      });
    },
    [beginEdit, doRender, engine],
  );

  const setIntensity = useCallback(
    (id: string, v: number) => {
      beginEdit();
      setRegions((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, intensity: v } : r));
        regionsRef.current = next;
        const r = next.find((x) => x.id === id);
        doRender(
          next,
          schemesRef.current[activeSchemeRef.current].colors,
          r ? engine.bboxOf(r.slot) : null,
        );
        return next;
      });
    },
    [beginEdit, doRender, engine],
  );

  const toggleVisible = useCallback(
    (id: string) => {
      beginEdit();
      setRegions((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, visible: !r.visible } : r));
        regionsRef.current = next;
        const r = next.find((x) => x.id === id);
        doRender(
          next,
          schemesRef.current[activeSchemeRef.current].colors,
          r ? engine.bboxOf(r.slot) : null,
        );
        return next;
      });
      commitEdit();
    },
    [beginEdit, commitEdit, doRender, engine],
  );

  const renameRegion = useCallback(
    (id: string, name: string) => {
      beginEdit();
      setRegions((prev) => {
        const next = prev.map((r) => (r.id === id ? { ...r, name } : r));
        regionsRef.current = next;
        return next;
      });
      commitEdit();
    },
    [beginEdit, commitEdit],
  );

  const addRegion = useCallback(
    (role: RegionRole) => {
      const used = new Set(regionsRef.current.map((r) => r.slot));
      let slot = -1;
      for (let i = 0; i < MAX_SLOTS; i++) {
        if (!used.has(i)) {
          slot = i;
          break;
        }
      }
      if (slot < 0) {
        flashToast(`That is the maximum of ${MAX_SLOTS} surfaces.`);
        return;
      }

      beginEdit();
      const id = `r-${slot}-${Date.now().toString(36)}`;
      const n = regionsRef.current.filter((r) => r.role === role).length;
      const region: Region = {
        id,
        slot,
        name: n > 0 ? `${ROLE_LABEL[role]} ${n + 1}` : ROLE_LABEL[role],
        role,
        visible: true,
        intensity: role === "window" ? 0.8 : 1,
      };

      const nextRegions = [...regionsRef.current, region];
      const nextSchemes = schemesRef.current.map((s) => ({
        ...s,
        colors: { ...s.colors, [id]: ROLE_DEFAULT_COLOR[role] },
      }));
      regionsRef.current = nextRegions;
      schemesRef.current = nextSchemes;
      setRegions(nextRegions);
      setSchemes(nextSchemes);
      setActiveId(id);
      commitEdit();
    },
    [beginEdit, commitEdit, flashToast],
  );

  const deleteRegion = useCallback(
    (id: string) => {
      if (regionsRef.current.length <= 1) return;
      beginEdit();
      const r = regionsRef.current.find((x) => x.id === id);
      if (r) engine.clearSlot(r.slot);

      const nextRegions = regionsRef.current.filter((x) => x.id !== id);
      const nextSchemes = schemesRef.current.map((s) => {
        const c = { ...s.colors };
        delete c[id];
        return { ...s, colors: c };
      });
      regionsRef.current = nextRegions;
      schemesRef.current = nextSchemes;
      setRegions(nextRegions);
      setSchemes(nextSchemes);
      if (activeId === id) setActiveId(nextRegions[0].id);
      doRender(nextRegions, nextSchemes[activeSchemeRef.current].colors, null);
      commitEdit();
    },
    [activeId, beginEdit, commitEdit, doRender, engine],
  );

  const clearRegion = useCallback(
    (id: string) => {
      beginEdit();
      const r = regionsRef.current.find((x) => x.id === id);
      if (r) engine.clearSlot(r.slot);
      renderCurrent(null);
      commitEdit();
    },
    [beginEdit, commitEdit, engine, renderCurrent],
  );

  const resetAll = useCallback(() => {
    beginEdit();
    engine.clearAll();
    renderCurrent(null);
    commitEdit();
    flashToast("All selections cleared.");
  }, [beginEdit, commitEdit, engine, renderCurrent, flashToast]);

  /* --------------------------------------------------------- scheme ops */

  const selectScheme = useCallback(
    (i: number) => {
      endWand();
      setActiveScheme(i);
      activeSchemeRef.current = i;
      doRender(regionsRef.current, schemesRef.current[i].colors, null);
    },
    [doRender, endWand],
  );

  const addScheme = useCallback(() => {
    beginEdit();
    const cur = schemesRef.current[activeSchemeRef.current];
    const i = schemesRef.current.length;
    const next = [
      ...schemesRef.current,
      {
        id: `s-${Date.now().toString(36)}`,
        name: `Scheme ${SCHEME_LETTERS[i] ?? i + 1}`,
        colors: { ...cur.colors },
      },
    ];
    schemesRef.current = next;
    activeSchemeRef.current = i;
    setSchemes(next);
    setActiveScheme(i);
    commitEdit();
  }, [beginEdit, commitEdit]);

  const deleteScheme = useCallback(
    (i: number) => {
      if (schemesRef.current.length <= 1) return;
      beginEdit();
      const next = schemesRef.current.filter((_, k) => k !== i);
      const idx = Math.max(0, i - 1);
      schemesRef.current = next;
      activeSchemeRef.current = idx;
      setSchemes(next);
      setActiveScheme(idx);
      doRender(regionsRef.current, next[idx].colors, null);
      commitEdit();
    },
    [beginEdit, commitEdit, doRender],
  );

  const renameScheme = useCallback(
    (i: number, name: string) => {
      beginEdit();
      const next = schemesRef.current.map((s, k) => (k === i ? { ...s, name } : s));
      schemesRef.current = next;
      setSchemes(next);
      commitEdit();
    },
    [beginEdit, commitEdit],
  );

  const applyDesigner = useCallback(
    (d: DesignerScheme) => {
      beginEdit();
      const colorsNext: Record<string, string> = {};
      for (const r of regionsRef.current) colorsNext[r.id] = d.colors[r.role];
      const next = schemesRef.current.map((s, i) =>
        i === activeSchemeRef.current ? { ...s, colors: colorsNext } : s,
      );
      schemesRef.current = next;
      setSchemes(next);
      doRender(regionsRef.current, colorsNext, null);
      commitEdit();
      flashToast(`Applied “${d.name}”.`);
    },
    [beginEdit, commitEdit, doRender, flashToast],
  );

  /* ------------------------------------------------------------- export */

  const exportCurrent = useCallback(() => {
    const cv = document.createElement("canvas");
    cv.width = engine.width;
    cv.height = engine.height;
    cv.getContext("2d")?.putImageData(
      new ImageData(new Uint8ClampedArray(engine.out), engine.width, engine.height),
      0,
      0,
    );
    download(cv, `${fileName}-${schemes[activeScheme].name.replace(/\s+/g, "-")}.png`);
  }, [engine, fileName, schemes, activeScheme]);

  const exportBeforeAfter = useCallback(() => {
    const w = engine.width;
    const h = engine.height;
    const gap = 16;
    // Caption scales with the image so the sheet stays readable when it is
    // several thousand pixels wide.
    const fs = Math.max(18, Math.round(w / 40));
    const bar = Math.round(fs * 2.1);
    const cv = document.createElement("canvas");
    cv.width = w * 2 + gap;
    cv.height = h + bar;
    const ctx = cv.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#101010";
    ctx.fillRect(0, 0, cv.width, cv.height);

    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext("2d");
    if (!tctx) return;

    tctx.putImageData(new ImageData(new Uint8ClampedArray(engine.base), w, h), 0, 0);
    ctx.drawImage(tmp, 0, 0);
    tctx.putImageData(new ImageData(new Uint8ClampedArray(engine.out), w, h), 0, 0);
    ctx.drawImage(tmp, w + gap, 0);

    ctx.fillStyle = "#EDE9E1";
    ctx.font = `500 ${fs}px ui-sans-serif, system-ui, sans-serif`;
    ctx.textBaseline = "middle";
    ctx.fillText("Before", 6, h + bar / 2);
    ctx.fillText(`After — ${schemes[activeScheme].name}`, w + gap + 6, h + bar / 2);

    download(cv, `${fileName}-before-after.png`);
  }, [engine, fileName, schemes, activeScheme]);

  const exportSheet = useCallback(() => {
    const all = schemesRef.current;
    const w = engine.width;
    const h = engine.height;
    const cols = Math.min(all.length + 1, 3);
    const rows = Math.ceil((all.length + 1) / cols);
    const gap = 18;
    const fs = Math.max(18, Math.round(w / 40));
    const bar = Math.round(fs * 2.1);

    const cv = document.createElement("canvas");
    cv.width = cols * w + (cols - 1) * gap;
    cv.height = rows * (h + bar) + (rows - 1) * gap;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#101010";
    ctx.fillRect(0, 0, cv.width, cv.height);

    const tmp = document.createElement("canvas");
    tmp.width = w;
    tmp.height = h;
    const tctx = tmp.getContext("2d");
    if (!tctx) return;

    const tile = (index: number, data: Uint8ClampedArray, label: string) => {
      const c = index % cols;
      const r = Math.floor(index / cols);
      const x = c * (w + gap);
      const y = r * (h + bar + gap);
      tctx.putImageData(new ImageData(new Uint8ClampedArray(data), w, h), 0, 0);
      ctx.drawImage(tmp, x, y);
      ctx.fillStyle = "#EDE9E1";
      ctx.font = `500 ${fs}px ui-sans-serif, system-ui, sans-serif`;
      ctx.textBaseline = "middle";
      ctx.fillText(label, x + 6, y + h + bar / 2);
    };

    tile(0, engine.base, "Original");
    all.forEach((s, i) => {
      doRender(regionsRef.current, s.colors, null);
      tile(i + 1, engine.out, s.name);
    });

    // put the canvas back to whatever the user was looking at
    doRender(regionsRef.current, all[activeSchemeRef.current].colors, null);
    download(cv, `${fileName}-schemes.png`);
  }, [engine, doRender, fileName]);

  /* ------------------------------------------------------- pixel counts */

  useEffect(() => {
    if (!hasImage) return;
    const t = window.setTimeout(() => {
      const counts: Record<string, number> = {};
      for (const r of regionsRef.current) counts[r.id] = engine.pixelCount(r.slot);
      setPixelCounts(counts);
    }, 220);
    return () => window.clearTimeout(t);
  }, [version, hasImage, engine]);

  /* ---------------------------------------------------------- shortcuts */

  useEffect(() => {
    if (!hasImage) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "SELECT" || el.isContentEditable))
        return;

      const meta = e.metaKey || e.ctrlKey;
      if (meta && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (meta) return;

      switch (e.key.toLowerCase()) {
        case "w":
          setTool("wand");
          break;
        case "b":
          setTool("brush");
          break;
        case "e":
          setTool("eraser");
          break;
        case "h":
          setTool("pan");
          break;
        case "m":
          setShowMask((s) => !s);
          break;
        case "c":
          setCompare((c) => (c === "off" ? "split" : c === "split" ? "side" : "off"));
          break;
        case "[":
          setBrushSize((s) => Math.max(2, Math.round(s * 0.8)));
          break;
        case "]":
          setBrushSize((s) => Math.min(300, Math.round(s * 1.25)));
          break;
        default: {
          const n = Number(e.key);
          if (n >= 1 && n <= 9 && regionsRef.current[n - 1]) {
            selectRegion(regionsRef.current[n - 1].id);
          }
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hasImage, redo, undo, selectRegion]);

  useEffect(() => {
    endWand();
  }, [tool, endWand]);

  /* ------------------------------------------------------------- markup */

  if (!hasImage) {
    return (
      <main className="h-dvh w-full">
        <Dropzone onFile={onFile} onSample={onSample} busy={busy} />
      </main>
    );
  }

  const activeColor = colors[activeRegion?.id ?? ""] ?? "#cccccc";

  return (
    <main className="flex h-dvh w-full flex-col overflow-hidden">
      {/* --------------------------------------------------------- top */}
      <header className="anim-rise flex h-13 shrink-0 items-center gap-4 border-b border-line bg-panel px-4 py-2.5">
        <span className="wordmark text-[19px] leading-none text-ink">FACADE</span>

        <span className="hidden items-baseline gap-2 sm:flex">
          <span className="h-3.5 w-px bg-line" />
          <span className="truncate text-[12.5px] text-ink-dim">{fileName}</span>
          <span className="readout text-[10px] text-ink-faint">
            {engine.width}×{engine.height}
          </span>
        </span>

        <div className="ml-auto flex items-center gap-1.5">
          {/* compare */}
          <div className="flex items-center rounded-md border border-line-strong p-0.5">
            {(
              [
                ["off", IconEye, "Edit"],
                ["split", IconSplit, "Slider"],
                ["side", IconGrid, "Side by side"],
              ] as const
            ).map(([mode, Icon, label]) => (
              <button
                key={mode}
                onClick={() => setCompare(mode)}
                title={`${label}${mode === "off" ? "" : " compare"} (C)`}
                className={`focus-brass flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[12px] transition ${
                  compare === mode
                    ? "bg-raised text-ink"
                    : "text-ink-faint hover:text-ink-dim"
                }`}
              >
                <Icon size={14} />
                <span className="hidden md:inline">{label}</span>
              </button>
            ))}
          </div>

          {/* export */}
          <div className="relative">
            <button
              onClick={() => setExportOpen((o) => !o)}
              className="focus-brass flex items-center gap-1.5 rounded-md border border-line-strong px-3 py-1.5 text-[12.5px] text-ink-dim transition hover:border-brass hover:text-brass"
            >
              <IconDownload size={14} />
              <span className="hidden sm:inline">Export</span>
            </button>
            {exportOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setExportOpen(false)}
                />
                <div className="absolute right-0 top-[calc(100%+6px)] z-50 w-60 overflow-hidden rounded-md border border-line bg-panel-2 py-1 shadow-2xl">
                  {(
                    [
                      ["This scheme", exportCurrent],
                      ["Before & after", exportBeforeAfter],
                      ["All schemes — one sheet", exportSheet],
                    ] as const
                  ).map(([label, fn]) => (
                    <button
                      key={label}
                      onClick={() => {
                        setExportOpen(false);
                        fn();
                      }}
                      className="block w-full px-3 py-2 text-left text-[12.5px] text-ink-dim transition hover:bg-raised hover:text-ink"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>

          <button
            onClick={() => fileInput.current?.click()}
            title="Open a different photo"
            className="focus-brass flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[12.5px] text-ink-faint transition hover:text-ink"
          >
            <IconUpload size={14} />
            <span className="hidden lg:inline">New photo</span>
          </button>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
              e.target.value = "";
            }}
          />
        </div>
      </header>

      {/* -------------------------------------------------------- body */}
      <div className="flex min-h-0 flex-1">
        <div className="anim-left">
          <ToolRail
            tool={tool}
            onTool={setTool}
            canUndo={past.current.length > 0 || pending.current !== null}
            canRedo={future.current.length > 0}
            onUndo={undo}
            onRedo={redo}
            onResetAll={resetAll}
          />
        </div>

        <div className="relative min-w-0 flex-1">
          <Stage
            engine={engine}
            version={version}
            imageKey={imageKey}
            tool={tool}
            brushSize={brushSize}
            compare={compare}
            showMask={showMask}
            activeSlot={activeRegion?.slot ?? 0}
            onStroke={onStroke}
          />

          {/* tool options */}
          {compare === "off" && (
            /* inset-x + mx-auto rather than left-1/2: an absolutely positioned
               box with only `left` set is capped at half the container width,
               which squeezes the controls. */
            <div className="glassbar pointer-events-auto absolute inset-x-4 bottom-4 z-10 mx-auto flex w-fit items-center gap-4 rounded-full border border-line px-4 py-2.5 shadow-2xl">
              <span
                className="chip h-5 w-5 shrink-0"
                style={{ background: activeColor }}
                title={activeRegion?.name}
              />
              <span className="hidden max-w-28 truncate text-[12px] text-ink sm:block">
                {activeRegion?.name}
              </span>
              <span className="h-4 w-px shrink-0 bg-line" />

              {tool === "wand" && (
                <>
                  <label className="flex items-center gap-2.5">
                    <span className="label shrink-0 text-ink-faint">Tolerance</span>
                    <input
                      type="range"
                      min={1}
                      max={80}
                      value={tolerance}
                      className="w-24 sm:w-32"
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setTolerance(v);
                        refreshWand({ tolerance: v });
                      }}
                    />
                    <span className="readout w-6 shrink-0 text-[10px] text-ink-dim">
                      {tolerance}
                    </span>
                  </label>
                  <label className="hidden items-center gap-2.5 lg:flex">
                    <span className="label shrink-0 text-ink-faint">Feather</span>
                    <input
                      type="range"
                      min={0}
                      max={6}
                      value={feather}
                      className="w-16"
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setFeather(v);
                        refreshWand({ feather: v });
                      }}
                    />
                  </label>
                  <button
                    onClick={() => {
                      const v = !contiguous;
                      setContiguous(v);
                      refreshWand({ contiguous: v });
                    }}
                    title="Off = grab every matching pixel in the photo, even detached ones (all the windows at once)"
                    className={`rounded-full border px-2.5 py-1 text-[11px] transition ${
                      contiguous
                        ? "border-line-strong text-ink-faint hover:text-ink"
                        : "border-brass/50 bg-brass/10 text-brass"
                    }`}
                  >
                    {contiguous ? "Connected" : "Everywhere"}
                  </button>
                </>
              )}

              {(tool === "brush" || tool === "eraser") && (
                <>
                  <label className="flex items-center gap-2.5">
                    <span className="label shrink-0 text-ink-faint">Size</span>
                    <input
                      type="range"
                      min={2}
                      max={200}
                      value={brushSize}
                      className="w-24 sm:w-32"
                      onChange={(e) => setBrushSize(Number(e.target.value))}
                    />
                    <span className="readout w-7 shrink-0 text-[10px] text-ink-dim">
                      {brushSize}
                    </span>
                  </label>
                  <label className="hidden items-center gap-2.5 lg:flex">
                    <span className="label shrink-0 text-ink-faint">Edge</span>
                    <input
                      type="range"
                      min={0}
                      max={98}
                      value={Math.round(hardness * 100)}
                      className="w-16"
                      onChange={(e) => setHardness(Number(e.target.value) / 100)}
                    />
                  </label>
                </>
              )}

              {tool === "pan" && (
                <span className="text-[11.5px] text-ink-faint">
                  Drag to move · scroll to zoom
                </span>
              )}

              <span className="h-4 w-px shrink-0 bg-line" />
              <button
                onClick={() => setShowMask((s) => !s)}
                title="Highlight what is selected (M)"
                className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] transition ${
                  showMask
                    ? "border-brass/50 bg-brass/10 text-brass"
                    : "border-line-strong text-ink-faint hover:text-ink"
                }`}
              >
                Mask
              </button>
            </div>
          )}

          {/* first-run hint */}
          {tool === "wand" && Object.values(pixelCounts).every((c) => !c) && (
            <div className="pointer-events-none absolute inset-x-4 top-5 z-10 mx-auto w-fit rounded-full border border-line bg-panel/90 px-4 py-2 text-center text-[12px] text-ink-dim backdrop-blur">
              Click <span className="text-brass">{activeRegion?.name}</span> in the
              photo — then drag Tolerance to grow or shrink what it caught.
            </div>
          )}

          {toast && (
            <div className="pointer-events-none absolute inset-x-4 bottom-24 z-30 mx-auto flex w-fit items-center gap-2 rounded-full border border-line bg-panel-2 px-4 py-2 text-[12.5px] text-ink shadow-2xl">
              {toast}
            </div>
          )}
        </div>

        <div className="anim-right hidden lg:block">
          <Inspector
            regions={regions}
            activeId={activeRegion?.id ?? ""}
            colors={colors}
            pixelCounts={pixelCounts}
            schemes={schemes}
            activeScheme={activeScheme}
            onSelectRegion={selectRegion}
            onToggleVisible={toggleVisible}
            onRenameRegion={renameRegion}
            onDeleteRegion={deleteRegion}
            onClearRegion={clearRegion}
            onAddRegion={addRegion}
            onColorChange={setColor}
            onColorCommit={commitEdit}
            onIntensityChange={setIntensity}
            onSchemeSelect={selectScheme}
            onSchemeAdd={addScheme}
            onSchemeDelete={deleteScheme}
            onSchemeRename={renameScheme}
            onApplyDesigner={applyDesigner}
          />
        </div>
      </div>

      {/* narrow screens: the inspector becomes a sheet */}
      <MobileInspector
        regions={regions}
        activeId={activeRegion?.id ?? ""}
        colors={colors}
        pixelCounts={pixelCounts}
        schemes={schemes}
        activeScheme={activeScheme}
        onSelectRegion={selectRegion}
        onToggleVisible={toggleVisible}
        onRenameRegion={renameRegion}
        onDeleteRegion={deleteRegion}
        onClearRegion={clearRegion}
        onAddRegion={addRegion}
        onColorChange={setColor}
        onColorCommit={commitEdit}
        onIntensityChange={setIntensity}
        onSchemeSelect={selectScheme}
        onSchemeAdd={addScheme}
        onSchemeDelete={deleteScheme}
        onSchemeRename={renameScheme}
        onApplyDesigner={applyDesigner}
      />

      <span className="hidden">{histTick}</span>
    </main>
  );
}

/* ------------------------------------------------------------- mobile */

function MobileInspector(props: React.ComponentProps<typeof Inspector>) {
  const [open, setOpen] = useState(false);
  return (
    <div className="lg:hidden">
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-30 flex items-center gap-2 rounded-full border border-line-strong bg-panel-2 px-4 py-3 text-[13px] text-ink shadow-2xl"
      >
        <span
          className="chip h-4 w-4"
          style={{ background: props.colors[props.activeId] ?? "#555" }}
        />
        Colours
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60">
          <div
            className="absolute inset-0"
            onClick={() => setOpen(false)}
            aria-hidden
          />
          <div className="relative flex h-full animate-[slide-in-right_260ms_cubic-bezier(0.22,1,0.36,1)_both] flex-col">
            <button
              onClick={() => setOpen(false)}
              className="absolute -left-11 top-3 z-10 rounded-full border border-line-strong bg-panel p-2 text-ink"
              aria-label="Close"
            >
              <IconX size={16} />
            </button>
            <Inspector {...props} />
          </div>
        </div>
      )}
    </div>
  );
}
