/**
 * A procedurally drawn demo house, so the tool is usable the second it loads.
 *
 * It is deliberately drawn with gradients, siding lines, shingle bands and film
 * grain rather than flat fills — flat colour would make the recolour look good
 * for the wrong reason. Shading is the thing being preserved, so the demo has
 * to have some.
 */

const W = 1440;
const H = 1000;

function lerpShade(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  stops: Array<[number, string]>,
): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, c] of stops) g.addColorStop(p, c);
  return g;
}

export function drawSampleHouse(): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  if (!ctx) return cv;

  /* ------------------------------------------------------------- sky */
  ctx.fillStyle = lerpShade(ctx, 0, 0, 0, H * 0.7, [
    [0, "#8FB3D0"],
    [0.55, "#BBD3E4"],
    [1, "#DCE7EE"],
  ]);
  ctx.fillRect(0, 0, W, H);

  // a couple of soft clouds
  ctx.save();
  ctx.globalAlpha = 0.5;
  for (const [cx, cy, r] of [
    [260, 150, 90],
    [330, 165, 70],
    [1140, 110, 80],
    [1220, 130, 55],
  ] as const) {
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  /* ---------------------------------------------------------- ground */
  const groundY = 812;
  ctx.fillStyle = lerpShade(ctx, 0, groundY, 0, H, [
    [0, "#7E8C5A"],
    [1, "#5F6B42"],
  ]);
  ctx.fillRect(0, groundY, W, H - groundY);

  // path
  ctx.fillStyle = "#B9B2A4";
  ctx.beginPath();
  ctx.moveTo(660, groundY);
  ctx.lineTo(790, groundY);
  ctx.lineTo(880, H);
  ctx.lineTo(560, H);
  ctx.closePath();
  ctx.fill();

  /* ------------------------------------------------- house geometry */
  const bx = 330; // body left
  const bw = 780; // body width
  const by = 400; // body top
  const bh = groundY - by; // body height

  // cast shadow on the lawn
  ctx.save();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = "#2A3018";
  ctx.beginPath();
  ctx.ellipse(bx + bw / 2 + 60, groundY + 18, bw * 0.62, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  /* ------------------------------------------------------ body wall */
  // Sun comes from the left, so the wall gets a gentle left-to-right falloff.
  ctx.fillStyle = lerpShade(ctx, bx, 0, bx + bw, 0, [
    [0, "#E2D6C0"],
    [0.45, "#D8CBB4"],
    [1, "#C3B79F"],
  ]);
  ctx.fillRect(bx, by, bw, bh);

  // horizontal lap-siding shadow lines
  ctx.save();
  ctx.strokeStyle = "rgba(90,76,56,0.16)";
  ctx.lineWidth = 2;
  for (let y = by + 18; y < groundY; y += 26) {
    ctx.beginPath();
    ctx.moveTo(bx, y);
    ctx.lineTo(bx + bw, y);
    ctx.stroke();
  }
  ctx.restore();

  // ambient occlusion where the ground meets the wall
  ctx.fillStyle = lerpShade(ctx, 0, groundY - 46, 0, groundY, [
    [0, "rgba(60,48,30,0)"],
    [1, "rgba(60,48,30,0.22)"],
  ]);
  ctx.fillRect(bx, groundY - 46, bw, 46);

  /* ----------------------------------------------------------- roof */
  const ridgeY = 196;
  const eaveY = by;
  const over = 46; // overhang

  ctx.fillStyle = lerpShade(ctx, bx, ridgeY, bx + bw, eaveY, [
    [0, "#565B5F"],
    [0.5, "#494D51"],
    [1, "#3A3E42"],
  ]);
  ctx.beginPath();
  ctx.moveTo(bx - over, eaveY);
  ctx.lineTo(bx + bw / 2, ridgeY);
  ctx.lineTo(bx + bw + over, eaveY);
  ctx.closePath();
  ctx.fill();

  // shingle courses, clipped to the roof triangle
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(bx - over, eaveY);
  ctx.lineTo(bx + bw / 2, ridgeY);
  ctx.lineTo(bx + bw + over, eaveY);
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = "rgba(18,20,22,0.30)";
  ctx.lineWidth = 3;
  for (let y = eaveY - 12; y > ridgeY; y -= 22) {
    ctx.beginPath();
    ctx.moveTo(bx - over, y);
    ctx.lineTo(bx + bw + over, y);
    ctx.stroke();
  }
  ctx.restore();

  /* -------------------------------------------------------- chimney */
  ctx.fillStyle = lerpShade(ctx, 880, 0, 960, 0, [
    [0, "#9E8A78"],
    [1, "#7E6C5C"],
  ]);
  ctx.fillRect(880, 210, 78, 150);
  ctx.fillStyle = "#6D5D4E";
  ctx.fillRect(870, 198, 98, 20);

  /* ----------------------------------------------- fascia / trim board */
  ctx.fillStyle = "#F3EFE6";
  ctx.save();
  ctx.translate(0, 0);
  // fascia along both roof edges
  ctx.lineWidth = 16;
  ctx.strokeStyle = "#F3EFE6";
  ctx.beginPath();
  ctx.moveTo(bx - over, eaveY + 8);
  ctx.lineTo(bx + bw / 2, ridgeY + 8);
  ctx.lineTo(bx + bw + over, eaveY + 8);
  ctx.stroke();
  ctx.restore();

  // corner boards
  ctx.fillStyle = "#F3EFE6";
  ctx.fillRect(bx, by, 22, bh);
  ctx.fillStyle = "#DED9CD";
  ctx.fillRect(bx + bw - 22, by, 22, bh);

  /* -------------------------------------------------------- windows */
  const drawWindow = (x: number, y: number, w: number, h: number) => {
    // frame
    ctx.fillStyle = "#F5F2EA";
    ctx.fillRect(x - 12, y - 12, w + 24, h + 24);
    ctx.fillStyle = "#E2DCCF";
    ctx.fillRect(x - 12, y + h + 4, w + 24, 12); // sill shadow side

    // glass
    ctx.fillStyle = lerpShade(ctx, x, y, x + w, y + h, [
      [0, "#8FA6B6"],
      [0.5, "#6F8797"],
      [1, "#57697A"],
    ]);
    ctx.fillRect(x, y, w, h);

    // sky reflection streak
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.globalAlpha = 0.45;
    ctx.fillStyle = "#DCEAF3";
    ctx.beginPath();
    ctx.moveTo(x - w * 0.2, y + h);
    ctx.lineTo(x + w * 0.55, y);
    ctx.lineTo(x + w * 0.95, y);
    ctx.lineTo(x + w * 0.15, y + h);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    // muntins
    ctx.strokeStyle = "#F5F2EA";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y);
    ctx.lineTo(x + w / 2, y + h);
    ctx.moveTo(x, y + h / 2);
    ctx.lineTo(x + w, y + h / 2);
    ctx.stroke();
  };

  drawWindow(420, 470, 130, 165);
  drawWindow(620, 470, 130, 165);
  drawWindow(890, 470, 130, 165);
  drawWindow(420, 690, 130, 100);
  drawWindow(890, 690, 130, 100);

  /* ----------------------------------------------------------- door */
  const dx = 640;
  const dy = 630;
  const dw = 120;
  const dh = groundY - dy;

  ctx.fillStyle = "#F5F2EA"; // casing
  ctx.fillRect(dx - 14, dy - 14, dw + 28, dh + 14);

  ctx.fillStyle = lerpShade(ctx, dx, 0, dx + dw, 0, [
    [0, "#7C4A3A"],
    [1, "#5F382C"],
  ]);
  ctx.fillRect(dx, dy, dw, dh);

  // recessed panels
  ctx.strokeStyle = "rgba(30,16,10,0.35)";
  ctx.lineWidth = 4;
  ctx.strokeRect(dx + 18, dy + 22, dw - 36, 60);
  ctx.strokeRect(dx + 18, dy + 100, dw - 36, 60);

  // handle
  ctx.fillStyle = "#C8A24A";
  ctx.beginPath();
  ctx.arc(dx + dw - 26, dy + 96, 7, 0, Math.PI * 2);
  ctx.fill();

  // step
  ctx.fillStyle = "#C4BDB0";
  ctx.fillRect(dx - 34, groundY, dw + 68, 22);

  /* ---------------------------------------------------------- grain */
  // Fine luminance noise, so the image behaves like a photograph rather than
  // vector art (and so magic-wand tolerance has something real to chew on).
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  let seed = 20240822;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < d.length; i += 4) {
    const n = (rnd() - 0.5) * 9;
    d[i] += n;
    d[i + 1] += n;
    d[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);

  return cv;
}
