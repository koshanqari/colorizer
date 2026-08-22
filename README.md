# Facade

Try paint colours on a photo of your actual house before you commit to any of them.

Upload a photo, click a surface — a wall, the roof, a window, the front door — and
the app selects that whole surface. Then try colours on it, build a few complete
schemes, and compare them side by side.

Everything runs in the browser. The photo is never uploaded anywhere.

## Running it

```bash
npm install
npm run dev      # http://localhost:3000
npm run build
```

## How it works

Three things do the heavy lifting, all in [`lib/engine.ts`](lib/engine.ts):

**Selection** compares pixels in CIE L\*a\*b\* with the lightness term deliberately
de-weighted (`WEIGHT_L`). A sunlit wall and the same wall in shadow differ hugely
in L\* but barely in a\* and b\*, so down-weighting lightness lets a single click
take the whole wall instead of stopping at the shadow line. Comparisons run
against a lightly blurred copy of the image so that sensor noise and JPEG
artefacts don't produce speckled edges — the recolour itself still uses the
untouched original.

**Masks are exclusive.** A pixel belongs to at most one surface, stored as a
single `owner` map plus an 8-bit `coverage` map for anti-aliased edges. That
removes every layer-ordering question and makes compositing a single pass.

**Recolouring preserves shading.** Each pixel is rendered as
`target × (pixelLuminance / regionMeanLuminance)` in linear light, with a soft
shoulder above 1.0 so highlights roll toward white instead of clipping. Brick
texture, shingle grain and shadows all survive — this is the difference between
a wall that looks painted and one that looks filled in with a paint bucket.

Undo history stores run-length-encoded mask snapshots, which compress uniform
masks by roughly 50–500×, so a deep undo stack stays cheap.

## Using it

| Key | |
|---|---|
| `W` `B` `E` `H` | wand · brush · eraser · pan |
| `[` `]` | brush size |
| `M` | highlight what's selected |
| `C` | cycle compare modes |
| `1`–`9` | jump to a surface |
| `⌘Z` / `⇧⌘Z` | undo / redo |

Hold <kbd>Alt</kbd> while clicking to subtract instead of add. After a wand click,
drag **Tolerance** to grow or shrink that selection live — it re-runs from the same
point, so you can dial in the edge by eye.

Working resolution is capped at 1800px on the long edge (`MAX_DIM`); every buffer
scales with it.
