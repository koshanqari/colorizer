"use client";

import { useRef, useState } from "react";
import { IconSparkle, IconUpload } from "./icons";

interface Props {
  onFile: (file: File) => void;
  onSample: () => void;
  busy?: boolean;
}

const STEPS: Array<[string, string]> = [
  ["01", "Drop in a photo of the house, taken in even daylight."],
  ["02", "Click a wall, the roof, a window. One click takes the whole surface."],
  ["03", "Try colours. Compare schemes side by side. Export the ones you like."],
];

export default function Dropzone({ onFile, onSample, busy }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  return (
    <div
      className="blueprint relative flex h-full w-full items-center justify-center overflow-y-auto bg-stage px-6 py-10"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) onFile(f);
      }}
    >
      {/* warm pool of light behind the card */}
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 h-[680px] w-[680px] -translate-x-1/2 -translate-y-1/2 rounded-full opacity-[0.16]"
        style={{
          background:
            "radial-gradient(circle, #C8A24A 0%, rgba(200,162,74,0.18) 42%, transparent 68%)",
        }}
      />

      <div className="relative w-full max-w-2xl">
        <header className="anim-rise mb-12 text-center" style={{ animationDelay: "60ms" }}>
          <h1 className="wordmark text-[clamp(3rem,9vw,5.5rem)] leading-[0.95] text-ink">
            FACADE
          </h1>
          <p className="mt-5 font-display text-xl italic text-ink-dim">
            See it before you paint it.
          </p>
          <p className="mx-auto mt-4 max-w-md text-[13.5px] leading-relaxed text-ink-faint">
            Choosing exterior colours from a 30&nbsp;mm paint chip is guesswork.
            Put the colour on your actual house instead.
          </p>
        </header>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="anim-rise group relative block w-full rounded-lg border border-dashed p-10 text-center transition-colors duration-200 disabled:opacity-60"
          style={{
            animationDelay: "180ms",
            borderColor: over ? "var(--color-brass)" : "var(--color-line-strong)",
            background: over ? "rgba(200,162,74,0.06)" : "rgba(23,23,23,0.55)",
          }}
        >
          <span className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-full border border-line-strong text-ink-dim transition-colors group-hover:border-brass group-hover:text-brass">
            <IconUpload size={19} />
          </span>
          <span className="block text-[15px] text-ink">
            {busy ? "Reading photo…" : "Drop a photo here, or click to browse"}
          </span>
          <span className="label mt-2.5 block text-ink-faint">
            JPG · PNG · WEBP — never leaves your device
          </span>
        </button>

        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
            e.target.value = "";
          }}
        />

        <div
          className="anim-rise mt-5 flex items-center justify-center gap-3"
          style={{ animationDelay: "260ms" }}
        >
          <span className="h-px w-10 bg-line" />
          <span className="label text-ink-faint">or</span>
          <span className="h-px w-10 bg-line" />
        </div>

        <button
          type="button"
          onClick={onSample}
          disabled={busy}
          className="anim-rise focus-brass mx-auto mt-5 flex items-center gap-2 rounded-full border border-line-strong bg-panel px-5 py-2.5 text-[13px] text-ink-dim transition hover:border-brass hover:text-brass disabled:opacity-60"
          style={{ animationDelay: "320ms" }}
        >
          <IconSparkle size={15} />
          Try it on the demo house
        </button>

        <ol className="anim-rise mt-14 grid gap-6 sm:grid-cols-3" style={{ animationDelay: "420ms" }}>
          {STEPS.map(([n, text]) => (
            <li key={n} className="border-t border-line pt-3.5">
              <span className="readout block text-[10px] tracking-widest text-brass">
                {n}
              </span>
              <p className="mt-2 text-[12.5px] leading-relaxed text-ink-faint">
                {text}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
