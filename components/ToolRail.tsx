"use client";

import type { Tool } from "@/lib/types";
import {
  IconBrush,
  IconEraser,
  IconHand,
  IconRedo,
  IconTrash,
  IconUndo,
  IconWand,
} from "./icons";

interface Props {
  tool: Tool;
  onTool: (t: Tool) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onResetAll: () => void;
}

const TOOLS: Array<{ id: Tool; label: string; key: string; Icon: typeof IconWand }> = [
  { id: "wand", label: "Smart select", key: "W", Icon: IconWand },
  { id: "brush", label: "Add with brush", key: "B", Icon: IconBrush },
  { id: "eraser", label: "Remove with brush", key: "E", Icon: IconEraser },
  { id: "pan", label: "Pan", key: "H", Icon: IconHand },
];

function RailButton({
  active,
  disabled,
  label,
  hint,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  label: string;
  hint?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`group relative flex h-10 w-10 items-center justify-center rounded-md border transition disabled:pointer-events-none disabled:opacity-30 ${
        active
          ? "border-brass/40 bg-brass/12 text-brass"
          : "border-transparent text-ink-dim hover:bg-raised hover:text-ink"
      }`}
    >
      {children}
      {active && (
        <span className="absolute -left-[9px] top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-full bg-brass" />
      )}
      <span className="pointer-events-none absolute left-[calc(100%+10px)] z-50 flex items-center gap-2 whitespace-nowrap rounded-md border border-line bg-panel-2 px-2.5 py-1.5 text-[12px] text-ink opacity-0 shadow-xl transition group-hover:opacity-100">
        {label}
        {hint && <kbd className="readout text-[10px] text-ink-faint">{hint}</kbd>}
      </span>
    </button>
  );
}

export default function ToolRail({
  tool,
  onTool,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onResetAll,
}: Props) {
  return (
    <nav className="flex w-14 shrink-0 flex-col items-center gap-1 border-r border-line bg-panel py-3">
      {TOOLS.map(({ id, label, key, Icon }) => (
        <RailButton
          key={id}
          active={tool === id}
          label={label}
          hint={key}
          onClick={() => onTool(id)}
        >
          <Icon size={18} />
        </RailButton>
      ))}

      <span className="my-2 h-px w-6 bg-line" />

      <RailButton label="Undo" hint="⌘Z" disabled={!canUndo} onClick={onUndo}>
        <IconUndo size={17} />
      </RailButton>
      <RailButton label="Redo" hint="⇧⌘Z" disabled={!canRedo} onClick={onRedo}>
        <IconRedo size={17} />
      </RailButton>

      <span className="mt-auto" />
      <RailButton label="Clear every selection" onClick={onResetAll}>
        <IconTrash size={17} />
      </RailButton>
    </nav>
  );
}
