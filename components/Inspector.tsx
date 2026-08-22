"use client";

import { useEffect, useMemo, useState } from "react";
import { inkOn, isValidHex, normalizeHex } from "@/lib/color";
import {
  DESIGNER_SCHEMES,
  PALETTES,
  ROLE_LABEL,
  type DesignerScheme,
} from "@/lib/palettes";
import type { Region, RegionRole, Scheme } from "@/lib/types";
import { IconEye, IconEyeOff, IconPlus, IconRefresh, IconTrash, IconX } from "./icons";

interface Props {
  regions: Region[];
  activeId: string;
  colors: Record<string, string>;
  pixelCounts: Record<string, number>;
  schemes: Scheme[];
  activeScheme: number;

  onSelectRegion: (id: string) => void;
  onToggleVisible: (id: string) => void;
  onRenameRegion: (id: string, name: string) => void;
  onDeleteRegion: (id: string) => void;
  onClearRegion: (id: string) => void;
  onAddRegion: (role: RegionRole) => void;
  onColorChange: (id: string, hex: string) => void;
  onColorCommit: () => void;
  onIntensityChange: (id: string, v: number) => void;

  onSchemeSelect: (i: number) => void;
  onSchemeAdd: () => void;
  onSchemeDelete: (i: number) => void;
  onSchemeRename: (i: number, name: string) => void;
  onApplyDesigner: (s: DesignerScheme) => void;
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-3">
      <span className="label text-ink-faint">{children}</span>
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export default function Inspector(p: Props) {
  const active = p.regions.find((r) => r.id === p.activeId) ?? p.regions[0];
  const activeColor = active ? (p.colors[active.id] ?? "#cccccc") : "#cccccc";

  const [hexDraft, setHexDraft] = useState(activeColor);
  const [editingRegion, setEditingRegion] = useState<string | null>(null);
  const [editingScheme, setEditingScheme] = useState<number | null>(null);
  const [adding, setAdding] = useState(false);
  const [group, setGroup] = useState<RegionRole>(active?.role ?? "body");

  useEffect(() => {
    setHexDraft(activeColor);
  }, [activeColor]);

  useEffect(() => {
    if (active) setGroup(active.role);
  }, [active?.id, active?.role]);

  const palette = useMemo(
    () => PALETTES.find((g) => g.role === group) ?? PALETTES[0],
    [group],
  );

  const matchedName = useMemo(() => {
    for (const g of PALETTES) {
      const s = g.swatches.find(
        (sw) => sw.hex.toLowerCase() === activeColor.toLowerCase(),
      );
      if (s) return s.name;
    }
    return null;
  }, [activeColor]);

  return (
    <aside className="flex h-full w-[336px] shrink-0 flex-col border-l border-line bg-panel">
      {/* ------------------------------------------------------- schemes */}
      <div className="border-b border-line px-4 py-3.5">
        <SectionLabel>Schemes</SectionLabel>
        <div className="flex flex-wrap items-center gap-1.5">
          {p.schemes.map((s, i) =>
            editingScheme === i ? (
              <input
                key={s.id}
                autoFocus
                defaultValue={s.name}
                onBlur={(e) => {
                  p.onSchemeRename(i, e.target.value.trim() || s.name);
                  setEditingScheme(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                  if (e.key === "Escape") setEditingScheme(null);
                }}
                className="w-24 rounded-full border border-brass bg-ground px-3 py-1.5 text-[12px] text-ink outline-none"
              />
            ) : (
              <button
                key={s.id}
                onClick={() => p.onSchemeSelect(i)}
                onDoubleClick={() => setEditingScheme(i)}
                title="Double-click to rename"
                className={`focus-brass rounded-full border px-3 py-1.5 text-[12px] transition ${
                  i === p.activeScheme
                    ? "border-brass bg-brass/10 text-brass"
                    : "border-line-strong text-ink-dim hover:border-ink-faint hover:text-ink"
                }`}
              >
                {s.name}
              </button>
            ),
          )}
          <button
            onClick={p.onSchemeAdd}
            className="focus-brass rounded-full border border-line-strong p-1.5 text-ink-faint transition hover:border-brass hover:text-brass"
            title="Duplicate current scheme"
          >
            <IconPlus size={13} />
          </button>
          {p.schemes.length > 1 && (
            <button
              onClick={() => p.onSchemeDelete(p.activeScheme)}
              className="focus-brass rounded-full border border-line-strong p-1.5 text-ink-faint transition hover:border-danger hover:text-danger"
              title="Delete this scheme"
            >
              <IconX size={13} />
            </button>
          )}
        </div>
        <p className="mt-2.5 text-[11.5px] leading-relaxed text-ink-faint">
          Schemes share your selections — only the colours differ. Make a few,
          then flip between them.
        </p>
      </div>

      <div className="scroll-thin flex-1 overflow-y-auto">
        {/* ----------------------------------------------------- regions */}
        <div className="border-b border-line px-4 py-4">
          <SectionLabel>Surfaces</SectionLabel>

          <ul className="space-y-1">
            {p.regions.map((r) => {
              const isActive = r.id === p.activeId;
              const count = p.pixelCounts[r.id] ?? 0;
              return (
                <li key={r.id}>
                  <div
                    onClick={() => p.onSelectRegion(r.id)}
                    className={`group flex cursor-pointer items-center gap-2.5 rounded-md border py-2 pl-2 pr-1.5 transition ${
                      isActive
                        ? "border-line-strong bg-panel-2"
                        : "border-transparent hover:bg-panel-2/60"
                    }`}
                  >
                    <span
                      className="chip h-6 w-6 shrink-0"
                      style={{ background: p.colors[r.id] ?? "#555" }}
                    />

                    <div className="min-w-0 flex-1">
                      {editingRegion === r.id ? (
                        <input
                          autoFocus
                          defaultValue={r.name}
                          onClick={(e) => e.stopPropagation()}
                          onBlur={(e) => {
                            p.onRenameRegion(r.id, e.target.value.trim() || r.name);
                            setEditingRegion(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") e.currentTarget.blur();
                            if (e.key === "Escape") setEditingRegion(null);
                          }}
                          className="w-full rounded border border-brass bg-ground px-1.5 py-0.5 text-[13px] text-ink outline-none"
                        />
                      ) : (
                        <div
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            setEditingRegion(r.id);
                          }}
                          className="truncate text-[13px] leading-tight text-ink"
                          title="Double-click to rename"
                        >
                          {r.name}
                        </div>
                      )}
                      <div className="readout mt-0.5 text-[9.5px] text-ink-faint">
                        {count === 0 ? (
                          <span className="text-brass/80">not selected yet</span>
                        ) : (
                          `${(count / 1000).toFixed(1)}k px · ${ROLE_LABEL[r.role]}`
                        )}
                      </div>
                    </div>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        p.onToggleVisible(r.id);
                      }}
                      className="rounded p-1.5 text-ink-faint opacity-0 transition hover:text-ink group-hover:opacity-100 data-[on=false]:opacity-100"
                      data-on={r.visible}
                      title={r.visible ? "Hide this colour" : "Show this colour"}
                    >
                      {r.visible ? <IconEye size={14} /> : <IconEyeOff size={14} />}
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {adding ? (
            <div className="mt-2.5 rounded-md border border-line-strong bg-panel-2 p-2.5">
              <span className="label mb-2 block text-ink-faint">Surface type</span>
              <div className="flex flex-wrap gap-1.5">
                {(Object.keys(ROLE_LABEL) as RegionRole[]).map((role) => (
                  <button
                    key={role}
                    onClick={() => {
                      p.onAddRegion(role);
                      setAdding(false);
                    }}
                    className="rounded border border-line-strong px-2.5 py-1 text-[12px] text-ink-dim transition hover:border-brass hover:text-brass"
                  >
                    {ROLE_LABEL[role]}
                  </button>
                ))}
                <button
                  onClick={() => setAdding(false)}
                  className="rounded px-2 py-1 text-[12px] text-ink-faint hover:text-ink"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setAdding(true)}
              className="focus-brass mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-dashed border-line-strong py-2 text-[12px] text-ink-faint transition hover:border-brass hover:text-brass"
            >
              <IconPlus size={13} /> Add a surface
            </button>
          )}
        </div>

        {/* ------------------------------------------------------- colour */}
        {active && (
          <div className="border-b border-line px-4 py-4">
            <SectionLabel>{active.name}</SectionLabel>

            <div
              className="relative flex h-20 items-end justify-between rounded-md p-3"
              style={{
                background: activeColor,
                boxShadow:
                  "inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(0,0,0,0.28), 0 2px 8px rgba(0,0,0,0.5)",
              }}
            >
              <span
                className="text-[13px] font-medium"
                style={{ color: inkOn(activeColor) }}
              >
                {matchedName ?? "Custom"}
              </span>
              <span
                className="readout text-[11px] uppercase opacity-80"
                style={{ color: inkOn(activeColor) }}
              >
                {activeColor}
              </span>
            </div>

            <div className="mt-2.5 flex items-center gap-2">
              <label className="relative h-8 w-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-line-strong">
                <span
                  className="absolute inset-0"
                  style={{ background: activeColor }}
                />
                <input
                  type="color"
                  value={activeColor}
                  onChange={(e) => p.onColorChange(active.id, e.target.value)}
                  onBlur={p.onColorCommit}
                  className="absolute -left-2 -top-2 h-16 w-16 cursor-pointer opacity-0"
                  title="Custom colour"
                />
              </label>
              <input
                value={hexDraft}
                onChange={(e) => {
                  const v = e.target.value;
                  setHexDraft(v);
                  if (isValidHex(v)) p.onColorChange(active.id, normalizeHex(v));
                }}
                onBlur={() => {
                  if (isValidHex(hexDraft)) p.onColorCommit();
                  else setHexDraft(activeColor);
                }}
                spellCheck={false}
                className="readout focus-brass h-8 flex-1 rounded-md border border-line-strong bg-ground px-2.5 text-[12px] uppercase text-ink outline-none"
              />
            </div>

            <div className="mt-4">
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="label text-ink-faint">Opacity</span>
                <span className="readout text-[10px] text-ink-dim">
                  {Math.round(active.intensity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(active.intensity * 100)}
                onChange={(e) =>
                  p.onIntensityChange(active.id, Number(e.target.value) / 100)
                }
                onPointerUp={p.onColorCommit}
              />
              <p className="mt-1 text-[11px] leading-relaxed text-ink-faint">
                Below 100% the original colour shows through — useful for a
                translucent stain or a gentle glass tint.
              </p>
            </div>

            <div className="mt-3.5 flex gap-2">
              <button
                onClick={() => p.onClearRegion(active.id)}
                className="focus-brass flex flex-1 items-center justify-center gap-1.5 rounded-md border border-line-strong py-1.5 text-[11.5px] text-ink-dim transition hover:border-ink-faint hover:text-ink"
              >
                <IconRefresh size={13} /> Clear selection
              </button>
              {p.regions.length > 1 && (
                <button
                  onClick={() => p.onDeleteRegion(active.id)}
                  className="focus-brass rounded-md border border-line-strong px-2.5 py-1.5 text-ink-faint transition hover:border-danger hover:text-danger"
                  title="Delete this surface"
                >
                  <IconTrash size={13} />
                </button>
              )}
            </div>
          </div>
        )}

        {/* ------------------------------------------------------ palette */}
        <div className="border-b border-line px-4 py-4">
          <div className="mb-3 flex items-center gap-2">
            <span className="label shrink-0 text-ink-faint">Palette</span>
            <span className="h-px flex-1 bg-line" />
            <select
              value={group}
              onChange={(e) => setGroup(e.target.value as RegionRole)}
              className="focus-brass rounded border border-line-strong bg-ground px-1.5 py-1 text-[11px] text-ink-dim outline-none"
            >
              {PALETTES.map((g) => (
                <option key={g.role} value={g.role}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {palette.swatches.map((s) => (
              <button
                key={s.hex + s.name}
                title={`${s.name} · ${s.hex}`}
                data-selected={s.hex.toLowerCase() === activeColor.toLowerCase()}
                onClick={() => {
                  if (!active) return;
                  p.onColorChange(active.id, s.hex);
                  p.onColorCommit();
                }}
                className="chip aspect-square w-full"
                style={{ background: s.hex }}
              />
            ))}
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
            {palette.note}
          </p>
        </div>

        {/* ---------------------------------------------------- designer */}
        <div className="px-4 py-4">
          <SectionLabel>Whole-house combinations</SectionLabel>
          <div className="space-y-1.5">
            {DESIGNER_SCHEMES.map((s) => (
              <button
                key={s.name}
                onClick={() => p.onApplyDesigner(s)}
                className="focus-brass group flex w-full items-center gap-3 rounded-md border border-transparent p-2 text-left transition hover:border-line-strong hover:bg-panel-2"
              >
                <span className="flex shrink-0 overflow-hidden rounded-[3px] shadow-[0_1px_3px_rgba(0,0,0,0.5)]">
                  {(["body", "trim", "roof", "door"] as const).map((role) => (
                    <span
                      key={role}
                      className="h-8 w-4"
                      style={{ background: s.colors[role] }}
                    />
                  ))}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[12.5px] text-ink">
                    {s.name}
                  </span>
                  <span className="block truncate text-[11px] text-ink-faint">
                    {s.blurb}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-ink-faint">
            Applies a colour to every surface at once, matched by type. Lands in
            the scheme you have open, so your other schemes stay put.
          </p>
        </div>
      </div>
    </aside>
  );
}
