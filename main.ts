// Sunday 6 December 2026 - one-image world news poster.
// Node standard library only. Draws a 1024x1024 newspaper poster
// programmatically and writes a deterministic PNG.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
type RGB = [number, number, number];
const px = new Uint8Array(W * H * 3);

function setPx(x: number, y: number, c: RGB): void {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  const i = (iy * W + ix) * 3;
  px[i] = c[0];
  px[i + 1] = c[1];
  px[i + 2] = c[2];
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let j = Math.max(0, Math.floor(y)); j < Math.min(H, y + h); j++)
    for (let i = Math.max(0, Math.floor(x)); i < Math.min(W, x + w); i++) setPx(i, j, c);
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  for (let j = Math.floor(cy - r); j <= cy + r; j++)
    for (let i = Math.floor(cx - r); i <= cx + r; i++)
      if ((i - cx) * (i - cx) + (j - cy) * (j - cy) <= r * r) setPx(i, j, c);
}

function ring(cx: number, cy: number, r: number, thick: number, c: RGB): void {
  for (let j = Math.floor(cy - r - thick); j <= cy + r + thick; j++)
    for (let i = Math.floor(cx - r - thick); i <= cx + r + thick; i++) {
      const d = Math.sqrt((i - cx) * (i - cx) + (j - cy) * (j - cy));
      if (Math.abs(d - r) <= thick / 2) setPx(i, j, c);
    }
}

function line(x1: number, y1: number, x2: number, y2: number, thick: number, c: RGB): void {
  const minX = Math.floor(Math.min(x1, x2) - thick);
  const maxX = Math.ceil(Math.max(x1, x2) + thick);
  const minY = Math.floor(Math.min(y1, y2) - thick);
  const maxY = Math.ceil(Math.max(y1, y2) + thick);
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  for (let j = minY; j <= maxY; j++)
    for (let i = minX; i <= maxX; i++) {
      let t = ((i - x1) * dx + (j - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const ex = x1 + t * dx - i;
      const ey = y1 + t * dy - j;
      if (ex * ex + ey * ey <= (thick / 2) * (thick / 2)) setPx(i, j, c);
    }
}

function poly(points: Array<[number, number]>, c: RGB): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const minX = Math.floor(Math.min(...xs));
  const maxX = Math.ceil(Math.max(...xs));
  const minY = Math.floor(Math.min(...ys));
  const maxY = Math.ceil(Math.max(...ys));
  for (let j = minY; j <= maxY; j++)
    for (let i = minX; i <= maxX; i++) {
      let inside = false;
      for (let a = 0, b = points.length - 1; a < points.length; b = a++) {
        const [xa, ya] = points[a];
        const [xb, yb] = points[b];
        if (ya > j !== yb > j && i < ((xb - xa) * (j - ya)) / (yb - ya) + xa)
          inside = !inside;
      }
      if (inside) setPx(i, j, c);
    }
}

function frame(x: number, y: number, w: number, h: number, thick: number, c: RGB): void {
  rect(x, y, w, thick, c);
  rect(x, y + h - thick, w, thick, c);
  rect(x, y, thick, h, c);
  rect(x + w - thick, y, thick, h, c);
}

// ---- PNG encoder (own implementation, deterministic) ----
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let v = n;
  for (let k = 0; k < 8; k++) v = v & 1 ? 0xedb88320 ^ (v >>> 1) : v >>> 1;
  crcTable[n] = v;
}
function crc32(buf: Buffer): number {
  let v = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    v = crcTable[(v ^ buf[i]) & 0xff] ^ (v >>> 8);
  return (v ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, "ascii");
  const tail = Buffer.alloc(4);
  tail.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 0);
  return Buffer.concat([head, data, tail]);
}
function encodePng(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let j = 0; j < H; j++) {
    raw[j * (1 + W * 3)] = 0;
    raw.set(px.subarray(j * W * 3, (j + 1) * W * 3), j * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour RGB
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- Stroke font: each glyph is segments on a 6x10 grid ----
type Seg = [number, number, number, number];
const GLYPH: Record<string, Seg[]> = {
  A: [[0,10,3,0],[3,0,6,10],[1.3,6.2,4.7,6.2]],
  B: [[0,0,0,10],[0,0,3.8,0],[3.8,0,5.8,2.2],[5.8,2.2,3.8,4.8],[3.8,4.8,0,4.8],[3.8,4.8,6,7.2],[6,7.2,3.8,10],[3.8,10,0,10]],
  C: [[6,2,4,0],[4,0,1.8,0],[1.8,0,0,2.5],[0,2.5,0,7.5],[0,7.5,1.8,10],[1.8,10,4,10],[4,10,6,8]],
  D: [[0,0,0,10],[0,0,3.4,0],[3.4,0,6,3],[6,3,6,7],[6,7,3.4,10],[3.4,10,0,10]],
  E: [[6,0,0,0],[0,0,0,10],[0,10,6,10],[0,5,4.6,5]],
  F: [[6,0,0,0],[0,0,0,10],[0,5,4.6,5]],
  G: [[6,2.2,4,0],[4,0,1.8,0],[1.8,0,0,2.5],[0,2.5,0,7.5],[0,7.5,1.8,10],[1.8,10,4.2,10],[4.2,10,6,8],[6,8,6,5.6],[6,5.6,3.6,5.6]],
  H: [[0,0,0,10],[6,0,6,10],[0,5,6,5]],
  I: [[1,0,5,0],[3,0,3,10],[1,10,5,10]],
  J: [[6,0,6,7.6],[6,7.6,4,10],[4,10,1.4,10],[1.4,10,0,8]],
  K: [[0,0,0,10],[6,0,0.6,5.4],[1.8,4.2,6,10]],
  L: [[0,0,0,10],[0,10,6,10]],
  M: [[0,10,0,0],[0,0,3,5.4],[3,5.4,6,0],[6,0,6,10]],
  N: [[0,10,0,0],[0,0,6,10],[6,10,6,0]],
  O: [[1.8,0,4.2,0],[4.2,0,6,2.4],[6,2.4,6,7.6],[6,7.6,4.2,10],[4.2,10,1.8,10],[1.8,10,0,7.6],[0,7.6,0,2.4],[0,2.4,1.8,0]],
  P: [[0,10,0,0],[0,0,4,0],[4,0,6,2.4],[6,2.4,4,5],[4,5,0,5]],
  Q: [[1.8,0,4.2,0],[4.2,0,6,2.4],[6,2.4,6,7.6],[6,7.6,4.2,10],[4.2,10,1.8,10],[1.8,10,0,7.6],[0,7.6,0,2.4],[0,2.4,1.8,0],[3.8,7.4,6.4,10.4]],
  R: [[0,10,0,0],[0,0,4,0],[4,0,6,2.4],[6,2.4,4,5],[4,5,0,5],[3.2,5,6,10]],
  S: [[6,1.8,4.2,0],[4.2,0,1.8,0],[1.8,0,0,2],[0,2,1.6,4.4],[1.6,4.4,4.6,5.6],[4.6,5.6,6,7.6],[6,7.6,4.2,10],[4.2,10,1.8,10],[1.8,10,0,8.4]],
  T: [[0,0,6,0],[3,0,3,10]],
  U: [[0,0,0,7.6],[0,7.6,1.8,10],[1.8,10,4.2,10],[4.2,10,6,7.6],[6,7.6,6,0]],
  V: [[0,0,3,10],[3,10,6,0]],
  W: [[0,0,1.4,10],[1.4,10,3,4],[3,4,4.6,10],[4.6,10,6,0]],
  X: [[0,0,6,10],[6,0,0,10]],
  Y: [[0,0,3,4.6],[6,0,3,4.6],[3,4.6,3,10]],
  Z: [[0,0,6,0],[6,0,0,10],[0,10,6,10]],
  "0": [[1.8,0,4.2,0],[4.2,0,6,2.4],[6,2.4,6,7.6],[6,7.6,4.2,10],[4.2,10,1.8,10],[1.8,10,0,7.6],[0,7.6,0,2.4],[0,2.4,1.8,0],[1.2,8.4,4.8,1.6]],
  "1": [[1.4,2.2,3.6,0],[3.6,0,3.6,10],[1.2,10,5.6,10]],
  "2": [[0.4,2,2,0],[2,0,4.4,0],[4.4,0,6,2.2],[6,2.2,0,10],[0,10,6,10]],
  "3": [[0.4,1.6,2.2,0],[2.2,0,4.4,0],[4.4,0,5.8,2.2],[5.8,2.2,4,4.8],[4,4.8,2,4.8],[4,4.8,6,7.4],[6,7.4,4.2,10],[4.2,10,1.6,10],[1.6,10,0.2,8.6]],
  "4": [[4.2,10,4.2,0],[4.2,0,0,7],[0,7,6,7]],
  "5": [[6,0,0.6,0],[0.6,0,0.4,4.4],[0.4,4.4,3.8,4.2],[3.8,4.2,6,6.4],[6,6.4,4.4,10],[4.4,10,1.4,10],[1.4,10,0,8.4]],
  "6": [[5.4,1.4,3,0],[3,0,0.6,3.4],[0.6,3.4,0,7.4],[0,7.4,1.8,10],[1.8,10,4.2,10],[4.2,10,6,7.8],[6,7.8,4.6,5.2],[4.6,5.2,0.6,5.6]],
  "7": [[0,0,6,0],[6,0,2.4,10]],
  "8": [[1.8,0,4.2,0],[4.2,0,5.6,2],[5.6,2,4.2,4.8],[4.2,4.8,1.8,4.8],[1.8,4.8,0.4,2],[0.4,2,1.8,0],[1.8,4.8,0.2,7.4],[0.2,7.4,1.8,10],[1.8,10,4.2,10],[4.2,10,5.8,7.4],[5.8,7.4,4.2,4.8]],
  "9": [[0.6,8.6,3,10],[3,10,5.4,6.6],[5.4,6.6,6,2.6],[6,2.6,4.2,0],[4.2,0,1.8,0],[1.8,0,0,2.2],[0,2.2,1.4,4.8],[1.4,4.8,5.4,4.4]],
  ".": [[2.6,9.6,3.4,9.6]],
  ",": [[3.4,8.6,2.4,10.4]],
  ":": [[2.8,3,3.2,3],[2.8,8,3.2,8]],
  ";": [[2.8,3,3.2,3],[3.4,8,2.4,10.4]],
  "'": [[3.4,0,2.8,2.4]],
  "-": [[0.8,5,5.2,5]],
  "+": [[3,1.6,3,8.4],[0.6,5,5.4,5]],
  "/": [[5.4,0,0.6,10]],
  "%": [[0.4,0,6,10],[0.4,2.2,2.2,0.4],[2.2,0.4,0.4,2.2],[5.6,9.6,3.8,7.8],[3.8,7.8,5.6,9.6]],
  "(": [[4.6,0.4,2,2.6],[2,2.6,2,7.4],[2,7.4,4.6,9.6]],
  ")": [[1.4,0.4,4,2.6],[4,2.6,4,7.4],[4,7.4,1.4,9.6]],
  "!": [[3,0,3,7],[2.8,9.6,3.2,9.6]],
  "?": [[0.6,1.8,2.4,0],[2.4,0,4.6,0.6],[4.6,0.6,5.4,2.8],[5.4,2.8,3,5.2],[3,5.2,3,7],[2.8,9.6,3.2,9.6]],
  " ": [],
};

function textWidth(s: string, size: number): number {
  return s.length * size * 0.72 - size * 0.12;
}
function text(x: number, y: number, s: string, size: number, c: RGB, bold = 1): void {
  const scale = size / 10;
  const thick = Math.max(1.6, size * 0.14 * bold);
  let cx = x;
  for (const ch of s.toUpperCase()) {
    const glyph = GLYPH[ch] || [];
    for (const g of glyph)
      if (g.length === 4)
        line(cx + g[0] * scale, y + g[1] * scale, cx + g[2] * scale, y + g[3] * scale, thick, c);
    cx += size * 0.72;
  }
}
function textC(cx: number, y: number, s: string, size: number, c: RGB, bold = 1): void {
  text(cx - textWidth(s, size) / 2, y, s, size, c, bold);
}

const CREAM: RGB = [247, 240, 221];
const INK: RGB = [24, 24, 32];
const RED: RGB = [178, 34, 34];
const NAVY: RGB = [18, 38, 74];
const GOLD: RGB = [232, 164, 32];
const TEAL: RGB = [0, 110, 110];
const WHITE: RGB = [255, 252, 244];
const SKY: RGB = [150, 198, 226];
const SAND: RGB = [238, 205, 150];

interface Story {
  tag: string;
  color: RGB;
  head: string[];
  body: string[];
  icon: string;
}
const STORIES: Story[] = [
  { tag: "CHINA - DISASTER", color: RED, icon: "tunnel",
    head: ["TUNNEL FIRE", "KILLS 26"],
    body: ["Truck blaze traps bus in", "Fujian expressway tunnel"] },
  { tag: "PAKISTAN - SECURITY", color: [120, 60, 140], icon: "mine",
    head: ["MINE ATTACK:", "8 HOSTAGES DEAD"],
    body: ["Reko Diq copper-gold site", "attacked; operations halted"] },
  { tag: "USA - JUSTICE", color: NAVY, icon: "star",
    head: ["FORT HOOD SHOOTER", "EXECUTED"],
    body: ["First US military execution", "since 1961, by firing squad"] },
  { tag: "UKRAINE - DIPLOMACY", color: TEAL, icon: "dove",
    head: ["ALLIES READY FOR", "PEACE TALKS"],
    body: ["Ukraine, US and Europe ask", "Moscow to agree a date"] },
  { tag: "CLIMATE - GLOBAL", color: [190, 90, 10], icon: "sun",
    head: ["FIRST MONTH", "ABOVE 2C"],
    body: ["November averaged 2.05C over", "preindustrial - preliminary data"] },
  { tag: "SPORT - ABU DHABI", color: [20, 120, 60], icon: "flag",
    head: ["F1 FINALE TODAY:", "HADJAR ON POLE"],
    body: ["First pole for Red Bull", "driver in season finale"] },
];

function drawIcon(kind: string, x: number, y: number, c: RGB): void {
  if (kind === "tunnel") {
    poly([[x, y + 44], [x, y + 18], [x + 22, y], [x + 44, y + 18], [x + 44, y + 44]], c);
    poly([[x + 12, y + 44], [x + 12, y + 24], [x + 22, y + 14], [x + 32, y + 24], [x + 32, y + 44]], CREAM);
    circle(x + 22, y + 34, 6, GOLD);
  } else if (kind === "mine") {
    poly([[x, y + 44], [x + 16, y + 8], [x + 28, y + 24], [x + 36, y + 12], [x + 48, y + 44]], c);
    circle(x + 24, y + 34, 5, GOLD);
  } else if (kind === "star") {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 24 : 10;
      pts.push([x + 24 + r * Math.cos(a), y + 24 + r * Math.sin(a)]);
    }
    poly(pts, c);
  } else if (kind === "dove") {
    circle(x + 20, y + 28, 14, c);
    circle(x + 36, y + 16, 8, c);
    poly([[x + 42, y + 16], [x + 52, y + 20], [x + 42, y + 24]], GOLD);
    poly([[x + 8, y + 30], [x - 4, y + 14], [x + 16, y + 18]], c);
  } else if (kind === "sun") {
    circle(x + 24, y + 24, 13, c);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      line(x + 24 + 17 * Math.cos(a), y + 24 + 17 * Math.sin(a),
           x + 24 + 24 * Math.cos(a), y + 24 + 24 * Math.sin(a), 4, c);
    }
  } else {
    rect(x + 4, y, 4, 46, INK);
    for (let r = 0; r < 3; r++)
      for (let col = 0; col < 4; col++)
        if ((r + col) % 2 === 0) rect(x + 8 + col * 10, y + r * 10, 10, 10, INK);
    frame(x + 8, y, 40, 30, 2, INK);
  }
}

function drawPoster(): void {
  rect(0, 0, W, H, CREAM);
  frame(10, 10, W - 20, H - 20, 5, INK);

  // Masthead
  textC(512, 26, "THE WORLD TODAY", 62, INK, 1.25);
  rect(28, 100, 968, 52, RED);
  textC(512, 110, "SUNDAY, 6 DECEMBER 2026", 34, WHITE, 1.15);
  textC(512, 160, "OVERNIGHT REPORTS + TODAY AROUND THE WORLD", 19, INK);

  // Hero panel
  rect(28, 190, 968, 292, NAVY);
  rect(28, 190, 968, 34, GOLD);
  text(48, 198, "MIDDLE EAST - TOP STORY, REPORTED OVERNIGHT", 20, INK, 1.1);
  text(48, 236, "HOUTHIS THREATEN", 47, WHITE, 1.15);
  text(48, 290, "RIYADH LANDMARKS", 47, WHITE, 1.15);
  text(48, 350, "Saudi-led coalition launches response", 23, SKY);
  text(48, 380, "after missile and drone attacks.", 23, SKY);
  text(48, 420, "Group warns Aramco HQ and Al Faisaliah", 20, WHITE);
  text(48, 446, "Tower if Sanaa is struck.", 20, WHITE);

  // Hero illustration: Riyadh skyline with pyramid tower
  rect(700, 392, 272, 10, SAND);
  rect(716, 320, 42, 72, SKY);
  rect(880, 306, 46, 86, SKY);
  poly([[772, 392], [812, 238], [852, 392]], SAND);
  poly([[800, 320], [812, 292], [824, 320]], NAVY);
  circle(812, 306, 7, GOLD);
  for (let i = 0; i < 7; i++) circle(726 + (i % 2) * 18, 334 + Math.floor(i / 2) * 16, 3, GOLD);
  for (let i = 0; i < 7; i++) circle(892 + (i % 2) * 18, 320 + Math.floor(i / 2) * 16, 3, GOLD);
  // warning marker over the skyline
  poly([[812, 196], [838, 232], [786, 232]], RED);
  text(806, 208, "!", 20, WHITE, 1.2);

  // Story grid: 2 columns x 3 rows
  const gx = [28, 520];
  const gy = [496, 648, 800];
  STORIES.forEach((s, idx) => {
    const x = gx[idx % 2];
    const y = gy[Math.floor(idx / 2)];
    rect(x, y, 476, 140, WHITE);
    frame(x, y, 476, 140, 3, INK);
    rect(x, y, 476, 28, s.color);
    text(x + 14, y + 5, s.tag, 18, WHITE, 1.1);
    drawIcon(s.icon, x + 404, y + 52, s.color);
    s.head.forEach((h, i) => text(x + 14, y + 34 + i * 30, h, 26, INK, 1.1));
    s.body.forEach((b, i) => text(x + 14, y + 95 + i * 18, b, 16, [60, 60, 70]));
  });

  textC(512, 956, "ONE DAY, ONE IMAGE - REPORTS AS FIRST PUBLISHED", 18, INK);
  rect(28, 986, 968, 4, RED);
}

drawPoster();
const png = encodePng();
if (W !== 1024 || H !== 1024) throw new Error("poster must be 1024x1024");
if (png.length > 1048576) throw new Error("poster exceeds 1 MiB: " + png.length);
if (png[0] !== 137 || png[1] !== 80 || png[2] !== 78 || png[3] !== 71)
  throw new Error("encoder did not produce a PNG signature");
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "entry.png"), png);
