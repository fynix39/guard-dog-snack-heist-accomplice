// World's Worst Guard Dog: The Snack Heist
// Wordless flat-cartoon scene drawn from scratch with a tiny vector
// rasterizer (supersampled) and a hand-written PNG encoder.
// Node standard library only.

import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync, chmodSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;
const SS = 2; // supersampling factor for smooth edges
const SW = W * SS;
const SH = H * SS;
const buf = new Uint8Array(SW * SH * 4);

type RGB = [number, number, number];

function hex(s: string): RGB {
  return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
}

// Palette: midnight kitchen, warm hero dog, cool counter.
const INK = hex("#16233a");
const WALL_TOP = hex("#1d3a5f");
const WALL_BOT = hex("#27506e");
const FLOOR = hex("#8a5a3b");
const FLOOR_D = hex("#74482c");
const RUG = hex("#b5443c");
const RUG_D = hex("#96362f");
const MOON = hex("#ffe9a8");
const STAR = hex("#cfe6ff");
const CABINET = hex("#2e7d74");
const CABINET_D = hex("#25665e");
const COUNTER = hex("#f2d8a7");
const COUNTER_D = hex("#d9b87c");
const DOG = hex("#e8a54b");
const DOG_D = hex("#c97f2e");
const DOG_CREAM = hex("#ffe3b3");
const EAR = hex("#a8641f");
const NOSE = hex("#26324a");
const TONGUE = hex("#f27d8c");
const TONGUE_D = hex("#d95d70");
const COLLAR = hex("#d64541");
const TAG = hex("#ffd34d");
const CAP = hex("#2b5ea7");
const CAP_D = hex("#21497f");
const RAC = hex("#8d99ae");
const RAC_D = hex("#5d6b82");
const RAC_CREAM = hex("#eef2f7");
const SACK = hex("#a98a4f");
const SACK_D = hex("#8a6f3c");
const COOKIE = hex("#d99a4e");
const COOKIE_D = hex("#a96f2c");
const CHIP = hex("#5b3a1e");
const JAR = hex("#bfe3ea");
const JAR_D = hex("#8fc3d1");
const WHITE = hex("#ffffff");
const BLUSH = hex("#f4a261");
const SPARK = hex("#ffd34d");

// ---------- raster primitives (coordinates in final 1024 space) ----------

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= SW || y >= SH) return;
  const i = (y * SW + x) * 4;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
}

function fillAll(c: RGB): void {
  for (let i = 0; i < SW * SH; i++) {
    buf[i * 4] = c[0]; buf[i * 4 + 1] = c[1]; buf[i * 4 + 2] = c[2]; buf[i * 4 + 3] = 255;
  }
}

// Vertical gradient band.
function gradBand(y0: number, y1: number, top: RGB, bot: RGB): void {
  const ya = Math.max(0, Math.floor(y0 * SS));
  const yb = Math.min(SH, Math.ceil(y1 * SS));
  for (let y = ya; y < yb; y++) {
    const t = (y / SS - y0) / Math.max(1, y1 - y0);
    const c: RGB = [
      Math.round(top[0] + (bot[0] - top[0]) * t),
      Math.round(top[1] + (bot[1] - top[1]) * t),
      Math.round(top[2] + (bot[2] - top[2]) * t),
    ];
    for (let x = 0; x < SW; x++) setPx(x, y, c);
  }
}

type Pt = [number, number];

function fillPoly(pts: Pt[], c: RGB): void {
  let minY = Infinity, maxY = -Infinity;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  const ya = Math.max(0, Math.floor(minY * SS));
  const yb = Math.min(SH - 1, Math.ceil(maxY * SS));
  const n = pts.length;
  for (let y = ya; y <= yb; y++) {
    const yc = (y + 0.5) / SS;
    const xs: number[] = [];
    for (let i = 0; i < n; i++) {
      const [x1, y1] = pts[i];
      const [x2, y2] = pts[(i + 1) % n];
      if ((y1 <= yc && y2 > yc) || (y2 <= yc && y1 > yc)) {
        xs.push(x1 + ((yc - y1) / (y2 - y1)) * (x2 - x1));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.round(xs[k] * SS));
      const xb = Math.min(SW - 1, Math.round(xs[k + 1] * SS));
      for (let x = xa; x <= xb; x++) setPx(x, y, c);
    }
  }
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0): void {
  const R = Math.max(rx, ry);
  const xa = Math.max(0, Math.floor((cx - R) * SS));
  const xb = Math.min(SW - 1, Math.ceil((cx + R) * SS));
  const ya = Math.max(0, Math.floor((cy - R) * SS));
  const yb = Math.min(SH - 1, Math.ceil((cy + R) * SS));
  const cos = Math.cos(rot), sin = Math.sin(rot);
  for (let y = ya; y <= yb; y++) {
    const dy = (y + 0.5) / SS - cy;
    for (let x = xa; x <= xb; x++) {
      const dx = (x + 0.5) / SS - cx;
      const u = (dx * cos + dy * sin) / rx;
      const v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) setPx(x, y, c);
    }
  }
}

function circle(cx: number, cy: number, r: number, c: RGB): void {
  ellipse(cx, cy, r, r, c);
}

// Ellipse with a dark outline ring.
function oEllipse(cx: number, cy: number, rx: number, ry: number, c: RGB, ow = 7, rot = 0): void {
  ellipse(cx, cy, rx + ow, ry + ow, INK, rot);
  ellipse(cx, cy, rx, ry, c, rot);
}

function capsule(x1: number, y1: number, x2: number, y2: number, r: number, c: RGB): void {
  const xa = Math.max(0, Math.floor((Math.min(x1, x2) - r) * SS));
  const xb = Math.min(SW - 1, Math.ceil((Math.max(x1, x2) + r) * SS));
  const ya = Math.max(0, Math.floor((Math.min(y1, y2) - r) * SS));
  const yb = Math.min(SH - 1, Math.ceil((Math.max(y1, y2) + r) * SS));
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy || 1;
  for (let y = ya; y <= yb; y++) {
    const py = (y + 0.5) / SS;
    for (let x = xa; x <= xb; x++) {
      const px = (x + 0.5) / SS;
      let t = ((px - x1) * dx + (py - y1) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const ex = px - (x1 + t * dx), ey = py - (y1 + t * dy);
      if (ex * ex + ey * ey <= r * r) setPx(x, y, c);
    }
  }
}

// Thick stroked path through points (round joins via capsules).
function stroke(pts: Pt[], r: number, c: RGB): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    capsule(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], r, c);
  }
  if (pts.length === 1) circle(pts[0][0], pts[0][1], r, c);
}

// Outlined thick path: ink underlay then colour.
function oStroke(pts: Pt[], r: number, c: RGB, ow = 6): void {
  stroke(pts, r + ow, INK);
  stroke(pts, r, c);
}

// Cubic bezier flattened to points.
function bez(p0: Pt, p1: Pt, p2: Pt, p3: Pt, steps = 40): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return out;
}

// Quadratic bezier flattened.
function qbez(p0: Pt, p1: Pt, p2: Pt, steps = 40): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([
      u * u * p0[0] + 2 * u * t * p1[0] + t * t * p2[0],
      u * u * p0[1] + 2 * u * t * p1[1] + t * t * p2[1],
    ]);
  }
  return out;
}

// Filled blob from bezier segments, with outline stroke.
function blob(segs: Pt[][], c: RGB, ow = 7): void {
  const pts: Pt[] = [];
  for (const s of segs) for (const p of s) pts.push(p);
  fillPoly(pts, c);
  if (ow > 0) {
    const closed = [...pts, pts[0]];
    stroke(closed, ow / 2 + 2, INK);
  }
}

function rect(x: number, y: number, w: number, h: number, c: RGB): void {
  fillPoly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], c);
}

function oRect(x: number, y: number, w: number, h: number, c: RGB, ow = 6): void {
  rect(x - ow, y - ow, w + ow * 2, h + ow * 2, INK);
  rect(x, y, w, h, c);
}

// Rounded rectangle as polygon.
function rrectPts(x: number, y: number, w: number, h: number, r: number): Pt[] {
  const pts: Pt[] = [];
  const corners: [number, number, number][] = [
    [x + w - r, y + r, -Math.PI / 2],
    [x + w - r, y + h - r, 0],
    [x + r, y + h - r, Math.PI / 2],
    [x + r, y + r, Math.PI],
  ];
  for (const [cx, cy, a0] of corners) {
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (i / 8) * (Math.PI / 2);
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  return pts;
}

function oRRect(x: number, y: number, w: number, h: number, r: number, c: RGB, ow = 6): void {
  fillPoly(rrectPts(x - ow, y - ow, w + ow * 2, h + ow * 2, r + ow), INK);
  fillPoly(rrectPts(x, y, w, h, r), c);
}

// Arc stroke (angles in radians).
function arc(cx: number, cy: number, r: number, a0: number, a1: number, thick: number, c: RGB): void {
  const pts: Pt[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  stroke(pts, thick, c);
}

// Four-point sparkle.
function sparkle(cx: number, cy: number, r: number, c: RGB): void {
  const pts: Pt[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    const rad = i % 2 === 0 ? r : r * 0.32;
    pts.push([cx + rad * Math.cos(a), cy + rad * Math.sin(a)]);
  }
  fillPoly(pts, c);
}

// A cookie with chocolate chips (chip layout varies by seed).
function cookie(cx: number, cy: number, r: number, seed: number): void {
  oEllipse(cx, cy, r, r * 0.92, COOKIE, Math.max(3, r * 0.16));
  // bite notch shading: darker rim crescent at bottom
  ellipse(cx, cy + r * 0.55, r * 0.72, r * 0.34, COOKIE_D);
  ellipse(cx, cy + r * 0.42, r * 0.72, r * 0.34, COOKIE);
  const offs: [number, number][] = [
    [-0.45, -0.3], [0.1, -0.55], [0.5, -0.1], [-0.15, 0.15], [0.35, 0.45], [-0.55, 0.35],
  ];
  for (let i = 0; i < offs.length; i++) {
    const [ox, oy] = offs[(i + seed) % offs.length];
    circle(cx + ox * r, cy + oy * r, Math.max(2.5, r * 0.14), CHIP);
  }
}

// ---------- scene ----------

function drawKitchen(): void {
  fillAll(WALL_BOT);
  gradBand(0, 800, WALL_TOP, WALL_BOT);

  // Window with night sky, top centre-left behind the dog's cap.
  oRRect(398, 52, 252, 300, 26, hex("#12283f"), 8);
  // moon + stars inside window
  circle(578, 128, 40, MOON);
  circle(560, 116, 34, hex("#12283f"));
  const stars: Pt[] = [[440, 110], [492, 168], [452, 238], [540, 262], [606, 222], [498, 96], [428, 300], [596, 306]];
  for (const [sx, sy] of stars) sparkle(sx, sy, 11, STAR);
  // window frame cross
  rect(516, 52, 14, 300, hex("#0e2033"));
  rect(398, 192, 252, 14, hex("#0e2033"));
  // sill
  oRRect(382, 344, 284, 26, 10, hex("#3d6a8a"), 6);

  // Hanging pans / shelf hints on the left wall (simple shapes, no labels).
  oRRect(56, 120, 210, 18, 8, hex("#3d6a8a"), 5);
  // little plant pot on shelf
  blob([[[96, 120], [150, 120], [142, 76], [104, 76]]], hex("#c96f4a"), 5);
  ellipse(100, 62, 26, 15, hex("#3f9e63"), -0.6);
  ellipse(146, 58, 26, 15, hex("#359457"), 0.6);
  ellipse(123, 44, 16, 26, hex("#46b06e"));
  // small potted herb beside the plant
  blob([[[196, 120], [238, 120], [232, 88], [202, 88]]], hex("#4a90b8"), 5);
  ellipse(204, 76, 18, 11, hex("#3f9e63"), -0.6);
  ellipse(230, 74, 18, 11, hex("#359457"), 0.6);

  // Floor
  rect(0, 796, 1024, 228, FLOOR);
  rect(0, 796, 1024, 14, FLOOR_D);
  for (let i = 0; i < 6; i++) rect(0, 842 + i * 34, 1024, 5, FLOOR_D);
  // Rug under dog + sack
  ellipse(360, 946, 380, 66, RUG_D);
  ellipse(360, 938, 380, 66, RUG);
  ellipse(360, 938, 300, 48, RUG_D);
  ellipse(360, 938, 300, 48, RUG);
  ellipse(360, 938, 210, 32, hex("#c9574e"));

  // Counter block on the right.
  // cabinet body
  oRect(618, 560, 406, 330, CABINET, 7);
  // cabinet doors
  oRRect(644, 596, 158, 258, 16, CABINET_D, 5);
  oRRect(644, 612, 126, 226, 12, CABINET, 0);
  oRRect(828, 596, 168, 258, 16, CABINET_D, 5);
  oRRect(844, 612, 136, 226, 12, CABINET, 0);
  circle(784, 726, 13, TAG);
  circle(852, 726, 13, TAG);
  // drawer strip under the countertop
  oRRect(644, 574, 352, 0 + 14, 6, CABINET_D, 0);
  // countertop slab with overhang
  oRRect(596, 516, 428, 52, 14, COUNTER, 7);
  rect(596, 548, 428, 10, COUNTER_D);
  // backsplash tiles hint
  for (let i = 0; i < 4; i++) rect(636 + i * 96, 452, 6, 64, hex("#35688c"));
  rect(618, 448, 406, 8, hex("#35688c"));
}

function drawJarAndCrumbs(): void {
  // Tipped-over cookie jar on the counter, mouth pointing left, no label.
  // glass body lying on its side, cookies visible inside
  blob([
    qbez([656, 452], [646, 512], [700, 520]),
    qbez([700, 520], [772, 524], [778, 486]),
    qbez([778, 486], [780, 442], [726, 436]),
    qbez([726, 436], [674, 432], [656, 452]),
  ], JAR, 7);
  cookie(724, 484, 26, 2);
  cookie(766, 462, 20, 4);
  // glass sheen over the cookies
  stroke(qbez([688, 452], [728, 444], [758, 458]), 8, WHITE);
  stroke(qbez([684, 504], [720, 512], [752, 504]), 6, JAR_D);
  // jar mouth rim (ellipse opening) with a cookie halfway out
  oEllipse(660, 480, 22, 42, JAR_D, 6);
  ellipse(660, 480, 12, 30, hex("#5f97a8"));
  cookie(638, 486, 25, 1);
  // lid rolled beside the jar
  oEllipse(596, 514, 32, 14, COLLAR, 5);
  ellipse(596, 507, 32, 10, hex("#e86a64"));
  circle(596, 500, 7, TAG);
  // crumbs scattered on the counter
  const crumbs: Pt[] = [[612, 536], [664, 538], [716, 536], [770, 534], [578, 522], [816, 536]];
  for (const [cx, cy] of crumbs) circle(cx, cy, 6, COOKIE_D);
}

function drawRaccoon(): void {
  // Striped tail curling up behind, on the right: alternating segments
  // drawn over an ink underlay so the stripes stay readable.
  const tail = bez([896, 508], [1002, 496], [1014, 356], [952, 282]);
  stroke(tail, 40, INK);
  for (let i = 0; i + 1 < tail.length; i++) {
    const band = Math.floor(i / 6) % 2 === 0 ? RAC : RAC_D;
    capsule(tail[i][0], tail[i][1], tail[i + 1][0], tail[i + 1][1], 33, band);
  }
  circle(952, 282, 33, RAC_D);

  // Body: plump teardrop sitting on counter (counter top ~516).
  blob([
    qbez([770, 516], [742, 420], [792, 356]),
    qbez([792, 356], [830, 312], [882, 336]),
    qbez([882, 336], [934, 362], [928, 448]),
    qbez([928, 448], [924, 504], [886, 516]),
    [[770, 516]],
  ], RAC, 7);
  // belly
  ellipse(848, 456, 52, 58, RAC_CREAM);
  // feet on counter edge
  oEllipse(786, 518, 34, 16, RAC_D, 5);
  oEllipse(902, 518, 34, 16, RAC_D, 5);

  // Head with stuffed cheeks.
  // ears
  blob([[[788, 300], [776, 238], [830, 262]]], RAC, 6);
  blob([[[788, 292], [784, 256], [814, 270]]], RAC_D, 0);
  blob([[[884, 268], [920, 214], [928, 282]]], RAC, 6);
  blob([[[892, 264], [912, 234], [916, 272]]], RAC_D, 0);
  // cheek-stuffed head: wide ellipse
  oEllipse(852, 322, 96, 78, RAC, 7);
  // stuffed cheek bulges
  oEllipse(776, 356, 46, 42, RAC_CREAM, 6);
  oEllipse(928, 356, 46, 42, RAC_CREAM, 6);
  circle(758, 386, 6, COOKIE_D);
  circle(946, 390, 6, COOKIE_D);
  // mask band
  blob([
    qbez([772, 312], [852, 272], [932, 312]),
    qbez([932, 312], [900, 356], [852, 352]),
    qbez([852, 352], [804, 356], [772, 312]),
  ], RAC_D, 0);
  // muzzle
  oEllipse(852, 368, 44, 32, RAC_CREAM, 5);
  // nose + smug mouth with cookie crumb
  oEllipse(852, 352, 15, 11, NOSE, 4);
  arc(836, 366, 18, 0.15 * Math.PI, 0.85 * Math.PI, 5, INK);
  arc(868, 366, 18, 0.15 * Math.PI, 0.85 * Math.PI, 5, INK);
  circle(876, 392, 7, COOKIE_D);
  circle(830, 396, 5, COOKIE_D);
  // gleeful closed-arc eyes inside mask (happy thief)
  arc(812, 318, 17, Math.PI * 1.08, Math.PI * 1.92, 7, WHITE);
  arc(892, 318, 17, Math.PI * 1.08, Math.PI * 1.92, 7, WHITE);
  // blush
  ellipse(786, 380, 16, 9, BLUSH);
  ellipse(918, 380, 16, 9, BLUSH);

  // Throwing arm (left, toward dog): raised, paw open after toss.
  oStroke(qbez([796, 410], [724, 392], [692, 330]), 21, RAC, 6);
  // open paw with toe beans
  oEllipse(688, 322, 27, 27, RAC_D, 6);
  circle(676, 308, 7, RAC_CREAM);
  circle(694, 302, 7, RAC_CREAM);
  circle(706, 318, 7, RAC_CREAM);
  ellipse(688, 330, 11, 9, RAC_CREAM);

  // Thumbs-up arm (right): light fist with a fat thumb raised beside it,
  // knuckle bumps along the top so it reads as a paw, not a finger.
  oStroke(qbez([908, 428], [958, 414], [960, 368]), 21, RAC, 6);
  // thumb first (behind fist top edge), thick and short with round tip
  oStroke([[942, 356], [936, 308]], 18, RAC_CREAM, 6);
  circle(936, 304, 18, RAC_CREAM);
  stroke(arcPts(936, 304, 18, Math.PI * 0.9, Math.PI * 2.05), 5, INK);
  // fist
  oEllipse(966, 352, 30, 32, RAC_CREAM, 6);
  // curled-finger bumps + grooves
  circle(946, 330, 11, RAC_CREAM);
  circle(966, 324, 11, RAC_CREAM);
  circle(986, 330, 11, RAC_CREAM);
  stroke(arcPts(946, 330, 11, Math.PI, Math.PI * 2), 4, INK);
  stroke(arcPts(966, 324, 11, Math.PI, Math.PI * 2), 4, INK);
  stroke(arcPts(986, 330, 11, Math.PI, Math.PI * 2), 4, INK);
  arc(966, 356, 17, -0.3, 1.1, 4, RAC_D);
}

function drawSack(): void {
  // Loot sack centre-bottom, mouth held open, cookies piled inside.
  // sack body
  blob([
    qbez([452, 716], [420, 820], [470, 902]),
    qbez([470, 902], [530, 946], [606, 916]),
    qbez([606, 916], [664, 886], [648, 790]),
    qbez([648, 790], [640, 736], [606, 716]),
    [[452, 716]],
  ], SACK, 8);
  // sack shading + patch
  blob([
    qbez([560, 724], [620, 800], [606, 916]),
    qbez([606, 916], [664, 886], [648, 790]),
    qbez([648, 790], [640, 736], [606, 716]),
    [[560, 724]],
  ], SACK_D, 0);
  oRRect(492, 812, 64, 56, 10, hex("#c2a15e"), 4);
  stroke([[492, 826], [556, 826]], 3, SACK_D);
  stroke([[492, 854], [556, 854]], 3, SACK_D);
  // open mouth: dark interior ellipse with rolled rim
  oEllipse(530, 716, 96, 34, hex("#4a3a20"), 7);
  // cookies heaped inside mouth
  cookie(486, 692, 30, 2);
  cookie(548, 686, 34, 4);
  cookie(596, 700, 26, 0);
  // rolled rim front lip
  arc(530, 716, 96, 0.06 * Math.PI, 0.94 * Math.PI, 13, SACK_D);
  arc(530, 716, 96, 0.06 * Math.PI, 0.94 * Math.PI, 6, SACK);
}

function drawDog(): void {
  // Wagging tail on the left with motion arcs.
  const tail = bez([168, 806], [78, 786], [66, 676], [126, 606]);
  oStroke(tail, 30, DOG, 7);
  circle(126, 606, 29, DOG_CREAM);
  stroke(arcPts(300, 712, 238, Math.PI * 0.84, Math.PI * 1.13), 9, SPARK);
  stroke(arcPts(300, 712, 272, Math.PI * 0.88, Math.PI * 1.09), 9, WHITE);
  stroke(arcPts(300, 712, 206, Math.PI * 0.8, Math.PI * 1.17), 8, SPARK);

  // Sitting body: big rounded haunch + chest.
  blob([
    qbez([150, 880], [110, 700], [176, 566]),
    qbez([176, 566], [220, 478], [330, 470]),
    qbez([330, 470], [446, 478], [470, 600]),
    qbez([470, 600], [486, 760], [440, 880]),
    [[150, 880]],
  ], DOG, 8);
  // cream chest/belly
  blob([
    qbez([238, 880], [222, 720], [268, 600]),
    qbez([268, 600], [306, 528], [362, 540]),
    qbez([362, 540], [420, 560], [424, 700]),
    qbez([424, 700], [424, 810], [398, 880]),
    [[238, 880]],
  ], DOG_CREAM, 0);
  // haunch line + hind paw
  arc(210, 790, 92, -0.5, 1.5, 6, DOG_D);
  oEllipse(196, 896, 74, 30, DOG, 7);
  stroke([[168, 884], [168, 904]], 5, INK);
  stroke([[204, 882], [204, 906]], 5, INK);
  oEllipse(430, 896, 66, 28, DOG, 7);
  stroke([[408, 884], [408, 904]], 5, INK);
  stroke([[440, 882], [440, 906]], 5, INK);

  // Front legs reaching right to hold the sack mouth open.
  // far leg (darker) reaching to the left rim of the sack
  oStroke(qbez([318, 628], [392, 660], [452, 700]), 28, DOG_D, 7);
  // paws gripping rim (drawn after sack in main order via drawDogPaws)
}

function arcPts(cx: number, cy: number, r: number, a0: number, a1: number): Pt[] {
  const pts: Pt[] = [];
  for (let i = 0; i <= 40; i++) {
    const a = a0 + ((a1 - a0) * i) / 40;
    pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return pts;
}

function drawDogHead(): void {
  // Head tilted toward raccoon (right): big hero face.
  const hx = 300, hy = 356;
  // floppy ears behind head
  blob([
    qbez([hx - 128, hy - 108], [hx - 216, hy - 40], [hx - 196, hy + 108]),
    qbez([hx - 196, hy + 108], [hx - 182, hy + 178], [hx - 116, hy + 150]),
    qbez([hx - 116, hy + 150], [hx - 84, hy + 60], [hx - 96, hy - 60]),
    qbez([hx - 96, hy - 60], [hx - 104, hy - 104], [hx - 128, hy - 108]),
  ], EAR, 8);
  blob([
    qbez([hx + 122, hy - 112], [hx + 196, hy - 60], [hx + 188, hy + 66]),
    qbez([hx + 188, hy + 66], [hx + 184, hy + 128], [hx + 128, hy + 118]),
    qbez([hx + 128, hy + 118], [hx + 96, hy + 40], [hx + 98, hy - 56]),
    qbez([hx + 98, hy - 56], [hx + 102, hy - 100], [hx + 122, hy - 112]),
  ], EAR, 8);

  // skull
  oEllipse(hx, hy, 168, 152, DOG, 8);
  // cream muzzle blaze
  ellipse(hx + 26, hy + 66, 104, 78, DOG_CREAM);
  ellipse(hx + 6, hy - 66, 58, 74, DOG_CREAM);

  // Guard cap, tilted, blank round badge (no lettering).
  blob([
    qbez([hx - 138, hy - 104], [hx - 96, hy - 196], [hx + 6, hy - 204]),
    qbez([hx + 6, hy - 204], [hx + 112, hy - 208], [hx + 142, hy - 128]),
    qbez([hx + 142, hy - 128], [hx + 60, hy - 96], [hx - 40, hy - 94]),
    qbez([hx - 40, hy - 94], [hx - 104, hy - 94], [hx - 138, hy - 104]),
  ], CAP, 8);
  // cap brim toward raccoon
  blob([
    qbez([hx + 66, hy - 118], [hx + 196, hy - 140], [hx + 224, hy - 104]),
    qbez([hx + 224, hy - 104], [hx + 160, hy - 78], [hx + 78, hy - 88]),
    qbez([hx + 78, hy - 88], [hx + 58, hy - 100], [hx + 66, hy - 118]),
  ], CAP_D, 7);
  // blank badge disc on cap
  oEllipse(hx + 2, hy - 156, 30, 30, TAG, 6);
  sparkle(hx + 2, hy - 156, 15, hex("#fff3c4"));

  // Eyes: sparkling, looking up-right at raccoon (pride).
  oEllipse(hx - 62, hy - 26, 27, 34, WHITE, 6);
  oEllipse(hx + 72, hy - 30, 27, 34, WHITE, 6);
  circle(hx - 44, hy - 38, 15, NOSE);
  circle(hx + 90, hy - 42, 15, NOSE);
  circle(hx - 39, hy - 45, 6, WHITE);
  circle(hx + 95, hy - 49, 6, WHITE);
  circle(hx - 56, hy - 28, 3.5, WHITE);
  circle(hx + 78, hy - 32, 3.5, WHITE);
  // raised happy brows
  arc(hx - 62, hy - 66, 34, Math.PI * 1.15, Math.PI * 1.75, 9, EAR);
  arc(hx + 72, hy - 70, 34, Math.PI * 1.2, Math.PI * 1.8, 9, EAR);
  // sparkles by eyes
  sparkle(hx + 128, hy - 66, 17, SPARK);
  sparkle(hx - 122, hy - 84, 13, SPARK);

  // Nose
  oEllipse(hx + 34, hy + 34, 40, 29, NOSE, 6);
  ellipse(hx + 20, hy + 24, 14, 8, hex("#5a6d8c"), -0.5);
  // Huge dopey open grin
  blob([
    qbez([hx - 66, hy + 66], [hx + 30, hy + 96], [hx + 118, hy + 52]),
    qbez([hx + 118, hy + 52], [hx + 116, hy + 138], [hx + 34, hy + 156]),
    qbez([hx + 34, hy + 156], [hx - 48, hy + 150], [hx - 66, hy + 66]),
  ], hex("#7a2e35"), 7);
  // teeth strip
  blob([
    qbez([hx - 58, hy + 70], [hx + 30, hy + 96], [hx + 110, hy + 58]),
    qbez([hx + 110, hy + 58], [hx + 104, hy + 84], [hx + 40, hy + 104]),
    qbez([hx + 40, hy + 104], [hx - 34, hy + 102], [hx - 58, hy + 70]),
  ], WHITE, 0);
  // tongue lolling out to the side
  blob([
    qbez([hx + 44, hy + 118], [hx + 104, hy + 112], [hx + 118, hy + 158]),
    qbez([hx + 118, hy + 158], [hx + 124, hy + 204], [hx + 84, hy + 212]),
    qbez([hx + 84, hy + 212], [hx + 48, hy + 210], [hx + 44, hy + 162]),
    qbez([hx + 44, hy + 162], [hx + 42, hy + 134], [hx + 44, hy + 118]),
  ], TONGUE, 6);
  stroke(qbez([hx + 82, hy + 130], [hx + 86, hy + 168], [hx + 84, hy + 198]), 5, TONGUE_D);
  // cheek blush + freckle dots
  ellipse(hx - 116, hy + 52, 24, 14, BLUSH);
  circle(hx - 92, hy + 40, 4, EAR);
  circle(hx - 78, hy + 52, 4, EAR);
  circle(hx + 128, hy + 30, 4, EAR);

  // Collar with round blank tag below chin.
  arc(hx + 6, hy + 128, 118, Math.PI * 0.18, Math.PI * 0.86, 17, COLLAR);
  arc(hx + 6, hy + 128, 118, Math.PI * 0.18, Math.PI * 0.86, 17, COLLAR);
  oEllipse(hx + 8, hy + 248, 24, 24, TAG, 6);
  sparkle(hx + 8, hy + 248, 11, hex("#fff3c4"));
}

function drawDogPawsOnSack(): void {
  // Near leg over the sack's top edge so the right paw visibly connects
  // back to the dog's chest (drawn after the sack on purpose).
  oStroke(qbez([398, 728], [516, 772], [622, 742]), 30, DOG, 7);
  // Paws gripping both sides of the sack mouth, fingers curled over rim.
  oEllipse(452, 710, 36, 30, DOG_D, 7);
  stroke([[436, 694], [434, 716]], 5, INK);
  stroke([[456, 692], [456, 718]], 5, INK);
  oEllipse(632, 738, 37, 32, DOG, 7);
  stroke([[618, 720], [616, 748]], 5, INK);
  stroke([[642, 718], [642, 750]], 5, INK);
}

function drawCookieArc(): void {
  // Dotted flight path: raccoon paw -> sack mouth, with cookies mid-flight.
  const path = qbez([672, 322], [492, 420], [540, 644], 60);
  for (let i = 2; i < path.length - 2; i += 4) {
    const [x, y] = path[i];
    circle(x, y, 9, WHITE);
    circle(x, y, 6, SPARK);
  }
  cookie(574, 402, 27, 1);
  cookie(530, 524, 24, 5);
  // motion ticks near flying cookies
  stroke([[608, 378], [632, 368]], 6, WHITE);
  stroke([[604, 400], [628, 396]], 6, WHITE);
  stroke([[562, 502], [586, 494]], 6, WHITE);
  // sparkles of delight around the heist
  sparkle(700, 250, 18, SPARK);
  sparkle(540, 300, 14, SPARK);
  sparkle(660, 620, 15, SPARK);
}

function drawScene(): void {
  drawKitchen();
  drawJarAndCrumbs();
  drawRaccoon();
  drawDog();        // body + legs (behind sack)
  drawSack();       // sack over leg ends
  drawDogPawsOnSack();
  drawDogHead();    // hero head on top
  drawCookieArc();  // flight path above all
}

// ---------- PNG encoding ----------

const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcData = new Uint8Array(4 + data.length);
  crcData.set(out.subarray(4, 8), 0);
  crcData.set(data, 4);
  dv.setUint32(8 + data.length, crc32(crcData));
  return out;
}

function encodePng(): Uint8Array {
  // Downsample supersampled buffer (box filter) to 1024x1024 RGB.
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    const rowOff = y * (1 + W * 3);
    raw[rowOff] = 0; // filter: none
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < SS; dy++) {
        for (let dx = 0; dx < SS; dx++) {
          const i = ((y * SS + dy) * SW + (x * SS + dx)) * 4;
          r += buf[i]; g += buf[i + 1]; b += buf[i + 2];
        }
      }
      const n = SS * SS;
      const o = rowOff + 1 + x * 3;
      raw[o] = Math.round(r / n);
      raw[o + 1] = Math.round(g / n);
      raw[o + 2] = Math.round(b / n);
    }
  }
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const idat = deflateSync(raw, { level: 9 });
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", idat), chunk("IEND", new Uint8Array(0))];
  const total = parts.reduce((a, p) => a + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

function main(): void {
  drawScene();
  const png = encodePng();
  const dir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
  mkdirSync(dir, { recursive: true });
  const path = join(dir, "entry.png");
  writeFileSync(path, png, { mode: 0o644 });
  chmodSync(path, 0o644);
}

main();
