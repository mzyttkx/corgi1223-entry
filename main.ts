// Corgi Astronaut Slurping Ramen in Zero Gravity
//
// One square, wordless picture, drawn deterministically with shapes only
// (Node standard library, hand-rolled PNG encoder). The scene is staged
// for a thumbnail read: a round station window full of Earth behind, and
// in front of it a very round corgi in a tiny white suit, floating at a
// tilt, short legs bicycling in the air. One paw holds chopsticks, the
// other reaches for a ramen cup that has drifted off on its own; the
// noodles have escaped into zero-gravity spirals, one long strand is
// being slurped straight into the corgi's happy mouth, and broth
// droplets, a halved egg and a narutomaki float around like small moons.

import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

const W = 1024;
const H = 1024;
const px = new Uint8Array(W * H * 4);
type Color = [number, number, number];

const C = {
  ink: [36, 34, 52] as Color,
  wallTop: [84, 96, 128] as Color,
  wallLow: [58, 68, 98] as Color,
  panel: [72, 84, 112] as Color,
  rivet: [140, 154, 182] as Color,
  space: [14, 20, 48] as Color,
  star: [255, 246, 214] as Color,
  earth: [72, 150, 226] as Color,
  earthDeep: [44, 104, 196] as Color,
  land: [92, 188, 120] as Color,
  cloud: [255, 255, 255] as Color,
  frame: [196, 206, 224] as Color,
  frameDark: [132, 146, 172] as Color,
  suit: [246, 248, 252] as Color,
  suitShade: [206, 216, 234] as Color,
  suitAccent: [232, 92, 84] as Color,
  teal: [56, 178, 184] as Color,
  corgi: [232, 150, 76] as Color,
  corgiDark: [198, 112, 48] as Color,
  cream: [253, 234, 204] as Color,
  pink: [244, 156, 162] as Color,
  nose: [52, 40, 44] as Color,
  tongue: [240, 116, 130] as Color,
  cup: [240, 120, 64] as Color,
  cupDark: [204, 84, 44] as Color,
  noodle: [252, 214, 130] as Color,
  noodleDark: [232, 178, 88] as Color,
  broth: [238, 170, 84] as Color,
  eggWhite: [255, 252, 244] as Color,
  yolk: [250, 186, 60] as Color,
  green: [96, 188, 104] as Color,
};

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
function mix(a: Color, b: Color, t: number): Color {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}
function setPx(x: number, y: number, color: Color, alpha = 1): void {
  const xi = Math.round(x);
  const yi = Math.round(y);
  if (xi < 0 || xi >= W || yi < 0 || yi >= H) return;
  const i = (yi * W + xi) * 4;
  const a = clamp(alpha, 0, 1);
  px[i] = Math.round(px[i] * (1 - a) + color[0] * a);
  px[i + 1] = Math.round(px[i + 1] * (1 - a) + color[1] * a);
  px[i + 2] = Math.round(px[i + 2] * (1 - a) + color[2] * a);
  px[i + 3] = 255;
}
function rect(x: number, y: number, w: number, h: number, color: Color, alpha = 1): void {
  for (let yy = Math.floor(y); yy < y + h; yy++)
    for (let xx = Math.floor(x); xx < x + w; xx++) setPx(xx, yy, color, alpha);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, color: Color, alpha = 1): void {
  for (let y = Math.floor(cy - ry); y <= cy + ry; y++)
    for (let x = Math.floor(cx - rx); x <= cx + rx; x++) {
      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) setPx(x, y, color, alpha);
    }
}
function circle(cx: number, cy: number, r: number, color: Color, alpha = 1): void {
  ellipse(cx, cy, r, r, color, alpha);
}
function outlinedEllipse(cx: number, cy: number, rx: number, ry: number, color: Color, outline = 7): void {
  ellipse(cx, cy, rx + outline, ry + outline, C.ink);
  ellipse(cx, cy, rx, ry, color);
}
function line(x0: number, y0: number, x1: number, y1: number, width: number, color: Color, alpha = 1): void {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2));
  for (let i = 0; i <= steps; i++)
    circle(x0 + (x1 - x0) * (i / steps), y0 + (y1 - y0) * (i / steps), width / 2, color, alpha);
}
function polygon(points: Array<[number, number]>, color: Color, alpha = 1): void {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++)
    for (let x = Math.floor(Math.min(...xs)); x <= Math.max(...xs); x++) {
      let inside = false;
      for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const [xi, yi] = points[i];
        const [xj, yj] = points[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi)
          inside = !inside;
      }
      if (inside) setPx(x, y, color, alpha);
    }
}
function arc(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, width: number, color: Color, alpha = 1): void {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry)));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    circle(cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, width / 2, color, alpha);
  }
}
/** A wavy noodle strand between two points, sagging sideways in zero-g. */
function noodle(x0: number, y0: number, x1: number, y1: number, waves: number, amp: number, width: number): void {
  const steps = 90;
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  let prev: [number, number] | null = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const off = Math.sin(t * Math.PI * waves) * amp * Math.sin(t * Math.PI);
    const p: [number, number] = [x0 + dx * t + nx * off, y0 + dy * t + ny * off];
    if (prev) {
      line(prev[0], prev[1], p[0], p[1], width + 4, C.noodleDark);
      line(prev[0], prev[1], p[0], p[1], width, C.noodle);
    }
    prev = p;
  }
}

// --- Station wall ----------------------------------------------------------------
for (let y = 0; y < H; y++) rect(0, y, W, 1, mix(C.wallTop, C.wallLow, y / H));
for (const x of [128, 896]) rect(x, 0, 4, H, C.panel, 0.8);
for (const y of [128, 896]) rect(0, y, W, 4, C.panel, 0.8);
for (const [x, y] of [[64, 64], [960, 64], [64, 960], [960, 960], [64, 512], [960, 512]] as Array<[number, number]>)
  circle(x, y, 10, C.rivet);
// Blinking-free status lights and a floating checklist board, top left.
rect(48, 176, 150, 196, C.frameDark);
rect(60, 188, 126, 172, C.suit);
for (let i = 0; i < 5; i++) {
  rect(78, 212 + i * 30, 18, 18, C.teal, 0.85);
  line(82, 221 + i * 30, 88, 227 + i * 30, 5, C.cloud);
  line(88, 227 + i * 30, 94, 215 + i * 30, 5, C.cloud);
  rect(108, 218 + i * 30, 58, 8, C.suitShade);
}
for (const [x, col] of [[856, C.suitAccent], [896, C.yolk], [936, C.green]] as Array<[number, Color]>)
  circle(x, 196, 15, col);

// --- Round window over Earth -------------------------------------------------------
circle(512, 452, 392, C.frameDark);
circle(512, 452, 368, C.frame);
circle(512, 452, 340, C.space);
// Stars, fixed pattern.
for (const [x, y, r] of [
  [300, 220, 5], [420, 168, 4], [610, 190, 5], [730, 268, 4], [250, 360, 4],
  [780, 420, 5], [660, 140, 3], [360, 300, 3], [700, 340, 3], [280, 520, 4],
] as Array<[number, number, number]>) {
  circle(x, y, r, C.star);
  line(x - r * 3, y, x + r * 3, y, 3, C.star, 0.7);
  line(x, y - r * 3, x, y + r * 3, 3, C.star, 0.7);
}
// Earth filling the lower window, clipped by hand to the porthole.
for (let y = 452; y < 800; y++)
  for (let x = 172; x < 852; x++) {
    const dx = x - 512;
    const dy = y - 452;
    if (dx * dx + dy * dy > 340 * 340) continue;
    const ex = x - 512;
    const ey = y - 1080;
    if (ex * ex + ey * ey < 560 * 560)
      setPx(x, y, mix(C.earth, C.earthDeep, clamp((y - 560) / 240, 0, 1)));
  }
for (const [x, y, rx, ry] of [
  [360, 640, 110, 42], [560, 700, 140, 48], [700, 620, 86, 34], [452, 756, 120, 36],
] as Array<[number, number, number, number]>) ellipse(x, y, rx, ry, C.land, 0.9);
for (const [x, y, rx, ry] of [
  [330, 600, 130, 26], [580, 652, 170, 30], [720, 580, 100, 22], [470, 724, 150, 26], [640, 764, 130, 24],
] as Array<[number, number, number, number]>) ellipse(x, y, rx, ry, C.cloud, 0.85);
arc(512, 452, 340, 340, Math.PI * 0.72, Math.PI * 1.28, 10, C.cloud, 0.35); // glass sheen
for (let i = 0; i < 12; i++) {
  const a = (i / 12) * Math.PI * 2;
  circle(512 + Math.cos(a) * 380, 452 + Math.sin(a) * 380, 11, C.rivet);
}

// --- Escaped ramen, floating free ---------------------------------------------------
// Broth droplets as perfect zero-g spheres.
for (const [x, y, r] of [
  [196, 700, 20], [250, 790, 14], [838, 700, 17], [884, 606, 12],
  [760, 836, 15], [150, 596, 11], [902, 788, 13],
] as Array<[number, number, number]>) {
  circle(x, y, r, C.broth);
  circle(x - r * 0.35, y - r * 0.35, r * 0.32, C.cloud, 0.85);
}
// Halved egg and narutomaki, orbiting.
outlinedEllipse(196, 812, 52, 40, C.eggWhite, 6);
circle(196, 812, 22, C.yolk);
circle(188, 804, 7, C.cloud, 0.8);
outlinedEllipse(856, 512, 44, 44, C.eggWhite, 6);
arc(856, 512, 26, 26, 0, Math.PI * 1.6, 11, C.pink);
arc(856, 512, 12, 12, Math.PI * 0.4, Math.PI * 2.1, 9, C.pink);
// Spring onion rings.
for (const [x, y] of [[286, 640], [812, 300], [700, 240]] as Array<[number, number]>)
  arc(x, y, 17, 17, 0, Math.PI * 2, 9, C.green);

// --- The corgi, floating at a tilt ---------------------------------------------------
// Backpack life-support box behind the suit.
polygon([[300, 520], [420, 470], [470, 640], [350, 700]], C.frameDark);
polygon([[318, 532], [414, 490], [456, 632], [360, 680]], C.frame);
circle(386, 560, 17, C.suitAccent);
circle(400, 606, 17, C.teal);
// Short legs bicycling: one kicked out, one tucked, booties on.
line(470, 786, 404, 884, 78, C.ink);
line(470, 786, 404, 884, 62, C.suit);
outlinedEllipse(392, 902, 52, 36, C.suitAccent, 7);
line(612, 796, 700, 872, 78, C.ink);
line(612, 796, 700, 872, 62, C.suit);
outlinedEllipse(724, 886, 52, 36, C.suitAccent, 7);
// The famous corgi rear, suit tail-flap included.
outlinedEllipse(368, 716, 92, 104, C.suit, 8);
ellipse(368, 716, 52, 62, C.cream);
circle(368, 690, 20, C.corgi);
// Round suit body with chest control panel.
outlinedEllipse(540, 668, 196, 176, C.suit, 8);
ellipse(540, 716, 128, 112, C.suitShade, 0.55);
rect(478, 612, 124, 96, C.frameDark);
rect(490, 624, 100, 72, C.ink);
circle(516, 650, 13, C.suitAccent);
circle(556, 650, 13, C.yolk);
rect(502, 674, 76, 12, C.teal);
arc(540, 668, 196, 176, Math.PI * 0.15, Math.PI * 0.85, 16, C.suitAccent); // belt stripe
// Left arm reaching after the drifting cup.
line(386, 620, 268, 700, 72, C.ink);
line(386, 620, 268, 700, 56, C.suit);
outlinedEllipse(248, 714, 42, 38, C.corgi, 6);
for (const [x, y] of [[228, 696], [252, 690], [272, 702]] as Array<[number, number]>)
  circle(x, y, 10, C.pink);
// Right arm up with chopsticks, mid-slurp.
line(676, 596, 788, 500, 72, C.ink);
line(676, 596, 788, 500, 56, C.suit);
outlinedEllipse(802, 488, 42, 38, C.corgi, 6);
line(802, 488, 918, 392, 11, C.corgiDark); // chopstick one
line(818, 508, 936, 448, 11, C.corgiDark); // chopstick two

// Head inside the bubble helmet: ears up, eyes shut with joy.
polygon([[428, 330], [452, 196], [534, 292]], C.ink);
polygon([[440, 316], [458, 222], [520, 292]], C.corgi);
polygon([[462, 300], [470, 248], [502, 288]], C.pink);
polygon([[652, 330], [628, 196], [546, 292]], C.ink);
polygon([[640, 316], [622, 222], [560, 292]], C.corgi);
polygon([[618, 300], [610, 248], [578, 288]], C.pink);
outlinedEllipse(540, 392, 152, 136, C.corgi, 8);
ellipse(540, 446, 104, 82, C.cream);
ellipse(540, 330, 62, 40, C.cream); // forehead blaze
// Closed happy eyes, raised brows, big grin around the noodle.
arc(472, 392, 34, 26, Math.PI * 1.08, Math.PI * 1.92, 11, C.ink);
arc(608, 392, 34, 26, Math.PI * 1.08, Math.PI * 1.92, 11, C.ink);
arc(472, 348, 36, 20, Math.PI * 1.15, Math.PI * 1.85, 8, C.corgiDark);
arc(608, 348, 36, 20, Math.PI * 1.15, Math.PI * 1.85, 8, C.corgiDark);
outlinedEllipse(540, 452, 34, 24, C.nose, 5);
circle(528, 444, 8, C.cloud, 0.85);
arc(540, 478, 58, 44, Math.PI * 0.12, Math.PI * 0.88, 11, C.ink); // grin
ellipse(540, 516, 30, 20, C.tongue); // tongue out, delighted
circle(446, 452, 26, C.pink, 0.6);
circle(634, 452, 26, C.pink, 0.6);
// Helmet bubble over everything, with a bright rim and reflection.
arc(540, 392, 196, 188, 0, Math.PI * 2, 13, C.cloud, 0.55);
arc(540, 392, 196, 188, Math.PI * 1.12, Math.PI * 1.62, 17, C.cloud, 0.9);
arc(452, 300, 60, 44, Math.PI * 1.05, Math.PI * 1.55, 13, C.cloud, 0.75);
rect(420, 556, 240, 34, C.frameDark); // helmet collar ring
rect(420, 556, 240, 12, C.frame);

// --- The ramen cup, drifting away with its noodles -----------------------------------
// Noodle spirals escaping upward from the cup toward the chopsticks.
noodle(842, 640, 918, 404, 5, 34, 11);
noodle(806, 648, 902, 430, 6, 42, 10);
noodle(876, 636, 934, 452, 4, 28, 10);
// The hero strand: chopsticks to mouth, being slurped.
noodle(916, 410, 596, 492, 7, 30, 12);
noodle(900, 438, 600, 506, 6, 24, 9);
// Cup body, tilted, broth surface visible.
polygon([[742, 648], [946, 624], [918, 792], [776, 806]], C.ink);
polygon([[754, 656], [934, 634], [908, 782], [784, 794]], C.cup);
polygon([[754, 656], [934, 634], [926, 692], [762, 714]], C.cupDark, 0.8);
ellipse(844, 646, 96, 30, C.ink);
ellipse(844, 646, 88, 24, C.broth);
for (const [x, y] of [[800, 640], [844, 652], [888, 638]] as Array<[number, number]>)
  arc(x, y, 24, 10, 0, Math.PI * 2, 8, C.noodle);
// A little rocket printed on the cup (shapes only, no letters).
polygon([[844, 700], [868, 748], [820, 748]], C.cloud);
circle(844, 728, 10, C.teal);
polygon([[820, 748], [800, 776], [826, 766]], C.suitAccent);
polygon([[868, 748], [888, 776], [862, 766]], C.suitAccent);

// Motion arcs: the slow zero-g tumble.
arc(540, 560, 330, 300, Math.PI * 0.95, Math.PI * 1.22, 9, C.cloud, 0.5);
arc(540, 560, 356, 326, Math.PI * 0.98, Math.PI * 1.18, 7, C.cloud, 0.35);
arc(844, 716, 150, 130, Math.PI * 1.55, Math.PI * 1.85, 8, C.cloud, 0.45);

// Vignette.
for (let i = 0; i < 22; i++) {
  const t = i / 22;
  rect(0, i * 4, W, 4, C.ink, 0.12 * (1 - t));
  rect(0, H - (i + 1) * 4, W, 4, C.ink, 0.16 * (1 - t));
}

// --- PNG encoding (zlib + CRC32, standard library only) -----------------------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++)
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, "ascii");
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  typeBuf.copy(out, 4);
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 8 + data.length);
  return out;
}
function encodePng(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(H * (1 + W * 4));
  for (let y = 0; y < H; y++) {
    const row = y * (1 + W * 4);
    raw[row] = 0;
    raw.set(px.subarray(y * W * 4, (y + 1) * W * 4), row + 1);
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const outputDir =
  process.env.OUTPUT_DIR || process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outputDir, { recursive: true });
const outputPath = path.join(outputDir, "entry.png");
const png = encodePng();
if (png.length > 1048576) throw new Error(`entry.png is ${png.length} bytes, over 1 MiB`);
fs.writeFileSync(outputPath, png);
console.log(`Wrote ${outputPath} (${W}x${H}, ${png.length} bytes)`);
