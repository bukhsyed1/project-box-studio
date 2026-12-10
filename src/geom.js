// Enclosure geometry built with manifold-3d (Apache-2.0).
// World frame: box centred on x/y, z = 0 at the bottom of the print. Units: mm.
// Faces: S = front (-y), N = back (+y), W = left (-x), E = right (+x), top = lid.
import Module from 'manifold-3d';
import { textContours } from './text.js';
import { boardFor, CUTOUTS } from './boards.js';

let M;
export async function initGeom() {
  M = await Module();
  M.setup();
}

const Q = 40;
const EPS = 0.01;
const PCB = 1.6;
const POST = 7;            // screw post diameter
const BOSS_R = 4;          // external screw boss radius
const LIP_T = 1.6;         // snap lid lip wall
const LIP_GAP = 0.2;       // clearance between lip and wall
const TEXT_INSET = 0.6;    // depth of two-colour text
const GF = 42, GF_BASE = 4.75;
export const SIDES = ['S', 'E', 'N', 'W'];

class Scope {
  constructor() { this.objs = []; }
  k(x) { this.objs.push(x); return x; }
  free() { for (const o of this.objs) { try { o.delete(); } catch { /* already freed */ } } this.objs = []; }
}

// 2D / 3D helpers -------------------------------------------------------------
function rr(S, w, d, r) {
  r = Math.max(0.05, Math.min(r, w / 2 - 0.01, d / 2 - 0.01));
  const sq = S.k(M.CrossSection.square([w - 2 * r, d - 2 * r], true));
  return S.k(sq.offset(r, 'Round', 2, Q));
}
function prismCS(S, cs, z1, z2) { return S.k(S.k(M.Manifold.extrude(cs, z2 - z1)).translate([0, 0, z1])); }
function prism(S, w, d, r, z1, z2) { return prismCS(S, rr(S, w, d, r), z1, z2); }
function cyl(S, r, z1, z2, x = 0, y = 0) { return S.k(S.k(M.Manifold.cylinder(z2 - z1, r, r, Q)).translate([x, y, z1])); }
function box3(S, x1, x2, y1, y2, z1, z2) {
  const [a, b] = [Math.min(x1, x2), Math.max(x1, x2)], [c, d] = [Math.min(y1, y2), Math.max(y1, y2)];
  return S.k(S.k(M.Manifold.cube([b - a, d - c, z2 - z1], false)).translate([a, c, z1]));
}
function U(S, list) { const l = list.filter(Boolean); return l.length ? S.k(M.Manifold.union(l)) : null; }
function U2(S, list) { const l = list.filter(Boolean); return l.length ? S.k(M.CrossSection.union(l)) : null; }
function frustum(S, a, z1, b, z2) {
  return S.k(M.Manifold.hull([prism(S, a[0], a[1], a[2], z1, z1 + EPS), prism(S, b[0], b[1], b[2], z2 - EPS, z2)]));
}

function area(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const [x1, y1] = poly[i], [x2, y2] = poly[(i + 1) % poly.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}
function ccw(poly) { return area(poly) < 0 ? poly.slice().reverse() : poly; }
function inside(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function evenOddCS(S, contours) {
  const items = contours.filter((c) => c.length >= 3 && Math.abs(area(c)) > 1e-6).map((c) => ({ c: ccw(c), depth: 0 }));
  for (const it of items) for (const o of items) if (o !== it && inside(it.c[0], o.c)) it.depth++;
  items.sort((a, b) => a.depth - b.depth);
  let cs = null;
  for (const it of items) {
    const piece = S.k(new M.CrossSection([it.c]));
    cs = !cs ? piece : S.k(it.depth % 2 === 0 ? cs.add(piece) : cs.subtract(piece));
  }
  return cs;
}
/** Text centred on 0,0, scaled to fit maxW × maxH. Returns { cs, w, h } or null. */
function textCS(S, str, maxW, maxH) {
  const contours = textContours(str);
  if (!contours.length || maxW <= 0 || maxH <= 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of contours) for (const [x, y] of c) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const bw = maxX - minX, bh = maxY - minY;
  const s = Math.min(maxW / bw, maxH / bh);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const cs = evenOddCS(S, contours.map((c) => c.map(([x, y]) => [(x - cx) * s, (y - cy) * s])));
  return cs ? { cs, w: bw * s, h: bh * s } : null;
}

function toMesh(man) {
  const m = man.getMesh();
  const n = m.vertProperties.length / m.numProp;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = m.vertProperties[i * m.numProp];
    pos[i * 3 + 1] = m.vertProperties[i * m.numProp + 1];
    pos[i * 3 + 2] = m.vertProperties[i * m.numProp + 2];
  }
  return { pos, tri: new Uint32Array(m.triVerts) };
}

// Layout ---------------------------------------------------------------------
/** Works out every dimension of the enclosure from the settings. */
export function layout(cfg) {
  const b = boardFor(cfg);
  const t = cfg.wall, f = cfg.floor;
  const R = Math.max(t + 0.6, cfg.radius);
  const out = { S: 0, E: 0, N: 0, W: 0 }, nports = { S: 0, E: 0, N: 0, W: 0 };
  b.ports.forEach((p, i) => {
    if (cfg.ports?.[i]?.on === false) return;
    out[p.side] = Math.max(out[p.side], p.out || 0);
    nports[p.side]++;
  });
  const m = {};
  for (const s of SIDES) m[s] = Math.max(cfg.gap, out[s] + 0.3);

  // Screw lid: a post in each inner corner. Make room on a side without connectors
  // (moving a connector side would recess the plug); otherwise use a boss outside the wall.
  const corners = [];
  if (cfg.lid === 'screw') {
    const need = POST + 0.5;
    for (const [a, c, sx, sy] of [['W', 'S', -1, -1], ['E', 'S', 1, -1], ['W', 'N', -1, 1], ['E', 'N', 1, 1]]) {
      if (m[a] >= need || m[c] >= need) { corners.push({ sx, sy, internal: true }); continue; }
      const free = [c, a].filter((s) => nports[s] === 0);
      if (free.length) { m[free[0]] = need; corners.push({ sx, sy, internal: true }); } else corners.push({ sx, sy, internal: false });
    }
  }
  const iL = b.L + m.W + m.E, iW = b.W + m.S + m.N;
  const oL = iL + 2 * t, oW = iW + 2 * t;
  const sh = Math.max(cfg.standoff, (b.below || 0) + 1);
  const Hc = sh + PCB + b.tall + cfg.clearance;
  const hRel = f + Hc;
  const base = cfg.mount === 'gridfinity' ? GF_BASE : 0;
  const posts = corners.map(({ sx, sy, internal }) => internal
    ? { x: sx * (iL / 2 - POST / 2), y: sy * (iW / 2 - POST / 2), sx, sy, internal }
    : { x: sx * (oL / 2 + 1), y: sy * (oW / 2 + 1), sx, sy, internal });
  const lidT = cfg.lid === 'screw' ? 3 : 2;
  const L = {
    b, t, f, R, rIn: Math.max(0.5, R - t), m, iL, iW, oL, oW, sh, Hc, hRel, base, posts, lidT, lipH: 4,
    bx0: -iL / 2 + m.W, by0: -iW / 2 + m.S, boardTop: f + sh + PCB,
  };
  const ext = posts.some((p) => !p.internal) ? 1 + BOSS_R : 0;
  const earX = cfg.mount === 'ears' ? 11 : 0;
  L.footprint = [Math.max(oL + 2 * ext, oL + 2 * earX), oW + 2 * ext];
  if (cfg.mount === 'gridfinity') {
    L.gf = [Math.ceil((L.footprint[0] + 0.5) / GF), Math.ceil((L.footprint[1] + 0.5) / GF)];
    L.footprint = [Math.max(L.footprint[0], L.gf[0] * GF - 0.5), Math.max(L.footprint[1], L.gf[1] * GF - 0.5)];
  }
  L.height = base + hRel + lidT;
  return L;
}

/** Board ports turned into cut specs: { key, face, u, v, shape, w, h, label, on }. v is above the box floor bottom. */
export function portCuts(L, cfg) {
  return L.b.ports.map((p, i) => {
    const o = cfg.ports?.[i] || {};
    const round = p.shape === 'round';
    const w = p.w + 1.0, h = round ? w : p.h + 1.0;
    return {
      key: `p${i}`, idx: i, name: p.name, face: p.side,
      u: p.side === 'S' || p.side === 'N' ? L.bx0 + p.at : L.by0 + p.at,
      v: L.boardTop + (p.z || 0) + (round ? p.w / 2 : p.h / 2),
      shape: round ? 'round' : 'rect', w, h, label: o.label ?? p.name, on: o.on !== false,
    };
  });
}

/** User cut-outs with their size resolved and their position kept on the face. */
export function userCuts(L, cfg) {
  return (cfg.cutouts || []).map((c) => {
    const t = CUTOUTS[c.type] || CUTOUTS.hole;
    const w = t.custom ? c.w ?? t.w : t.w;
    const h = t.shape === 'round' ? w : (t.custom ? c.h ?? t.h : t.h);
    return clampCut(L, { ...c, shape: t.shape, w, h, on: true });
  });
}

/** Keeps a cut-out inside the face it sits on. */
export function clampCut(L, c) {
  const cl = (x, a, b) => (a > b ? (a + b) / 2 : Math.min(b, Math.max(a, x)));
  const out = { ...c };
  if (c.face === 'top') {
    const mx = L.iL / 2 - LIP_T - 2 - c.w / 2, my = L.iW / 2 - LIP_T - 2 - c.h / 2;
    out.u = cl(c.u, -mx, mx); out.v = cl(c.v, -my, my);
  } else {
    const half = c.face === 'S' || c.face === 'N' ? L.iL / 2 : L.iW / 2;
    const mu = half - L.rIn - c.w / 2 - 0.5;
    out.u = cl(c.u, -mu, mu);
    out.v = cl(c.v, L.f + c.h / 2 + 0.5, L.hRel - c.h / 2 - 1.0);
  }
  return out;
}

// Face frames: everything for a wall is built facing -y (the S wall) and then turned.
function frame(L, face) {
  switch (face) {
    case 'S': return { half: L.oW / 2, rot: 0, loc: (u) => u };
    case 'N': return { half: L.oW / 2, rot: 180, loc: (u) => -u };
    case 'E': return { half: L.oL / 2, rot: 90, loc: (u) => u };
    default: return { half: L.oL / 2, rot: -90, loc: (u) => -u };
  }
}
/** Extrudes a 2D shape (in the face's u/v plane) between y0..y1 of the S frame and turns it onto the face. */
function onWall(S, L, face, cs, u, z, y0, y1) {
  const fr = frame(L, face);
  let s = prismCS(S, cs, 0, y1 - y0);
  s = S.k(s.rotate([90, 0, 0]));
  s = S.k(s.translate([fr.loc(u), y1, z]));
  if (fr.rot) s = S.k(s.rotate([0, 0, fr.rot]));
  return s;
}
function shapeCS(S, c) {
  return c.shape === 'round' ? S.k(M.CrossSection.circle(c.w / 2, Q)) : rr(S, c.w, c.h, Math.min(0.8, c.w / 4, c.h / 4));
}
function wallCutter(S, L, c) {
  const fr = frame(L, c.face);
  return onWall(S, L, c.face, shapeCS(S, c), c.u, L.base + c.v, -fr.half - 1, -fr.half + L.t + 1.5);
}

/** Outline of the box and lid: rounded rectangle plus any external screw bosses. */
function outerCS(S, L) {
  const parts = [rr(S, L.oL, L.oW, L.R)];
  for (const p of L.posts) if (!p.internal) parts.push(S.k(S.k(M.CrossSection.circle(BOSS_R, Q)).translate([p.x, p.y])));
  return U2(S, parts);
}

// Gridfinity foot (same profile as Drawer Studio's bins).
function gfFoot(S) {
  const a = [35.6, 35.6, 0.8], b = [37.2, 37.2, 1.6], e = [41.5, 41.5, 3.75];
  return U(S, [frustum(S, a, 0, b, 0.8), prism(S, b[0], b[1], b[2], 0.8 - EPS, 2.6 + EPS), frustum(S, b, 2.6, e, GF_BASE)]);
}

/** Wall label above (or below) a cut-out. Returns a solid or null. */
function wallLabel(S, L, c, warn, maxW) {
  const txt = (c.label || '').trim();
  if (!txt) return null;
  const T = textCS(S, txt, Math.min(Math.max(c.w + 10, 20), maxW), 3.6);
  if (!T) return null;
  if (T.h < 2) { warn.push(`The "${txt}" label is too crowded to print. Shorten it or move the opening.`); return null; }
  let v = c.v + c.h / 2 + 1.4 + T.h / 2;
  if (v + T.h / 2 > L.hRel - 1.2) v = c.v - c.h / 2 - 1.4 - T.h / 2;
  if (v - T.h / 2 < 1.0) { warn.push(`No room for the "${txt}" label`); return null; }
  const fr = frame(L, c.face);
  return onWall(S, L, c.face, T.cs, c.u, L.base + v, -fr.half, -fr.half + TEXT_INSET);
}

// Box ------------------------------------------------------------------------
export function buildBox(cfg) {
  const S = new Scope();
  const warn = [];
  try {
    const L = layout(cfg);
    const z0 = L.base;
    const zTop = z0 + L.hRel;
    const add = [], cut = [], texts = [];

    let box = prismCS(S, outerCS(S, L), z0, zTop);
    box = S.k(box.subtract(prism(S, L.iL, L.iW, L.rIn, z0 + L.f, zTop + 1)));

    // Board mounting.
    const floorTop = z0 + L.f;
    if (L.b.holes.length) {
      for (const h of L.b.holes) {
        const x = L.bx0 + h.x, y = L.by0 + h.y;
        add.push(cyl(S, Math.max(5.5, h.d + 3) / 2, floorTop - 0.5, floorTop + L.sh, x, y));
        cut.push(cyl(S, (h.d - 0.5) / 2, floorTop - Math.min(1, L.f - 0.8), floorTop + L.sh + 1, x, y));
      }
    } else {
      // Corner clips: a ledge under each corner and an L-shaped arm with a small nub over the board.
      const armTop = z0 + L.boardTop + 1.4;
      for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const cx = sx < 0 ? L.bx0 : L.bx0 + L.b.L, cy = sy < 0 ? L.by0 : L.by0 + L.b.W;
        add.push(box3(S, cx, cx - sx * 3, cy, cy - sy * 3, floorTop - EPS, floorTop + L.sh));
        add.push(box3(S, cx + sx * 0.3, cx + sx * 2.3, cy - sy * 6, cy + sy * 2.3, floorTop - EPS, armTop));
        add.push(box3(S, cx - sx * 6, cx + sx * 2.3, cy + sy * 0.3, cy + sy * 2.3, floorTop - EPS, armTop));
        const nz = z0 + L.boardTop + 0.25;
        add.push(box3(S, cx - sx * 0.4, cx + sx * 0.3, cy - sy * 6, cy - sy * 1, nz, nz + 0.8));
        add.push(box3(S, cx - sx * 6, cx - sx * 1, cy - sy * 0.4, cy + sy * 0.3, nz, nz + 0.8));
      }
    }

    // Lid fixing.
    if (cfg.lid === 'screw') {
      for (const p of L.posts) {
        if (p.internal) {
          add.push(cyl(S, POST / 2, floorTop - EPS, zTop, p.x, p.y));
          add.push(box3(S, p.x, p.sx * (L.iL / 2 + 0.5), p.y - POST / 2, p.y + POST / 2, floorTop - EPS, zTop));
          add.push(box3(S, p.x - POST / 2, p.x + POST / 2, p.y, p.sy * (L.iW / 2 + 0.5), floorTop - EPS, zTop));
        }
        if (cfg.screw === 'insert') cut.push(cyl(S, 2.0, zTop - 6, zTop + 1, p.x, p.y));
        else cut.push(cyl(S, 1.3, zTop - 10, zTop + 1, p.x, p.y));
      }
    } else {
      // Groove the lid's ridge clicks into.
      const g = prism(S, L.iL + 1.0, L.iW + 1.0, L.rIn + 0.5, zTop - 3, zTop - 2);
      cut.push(S.k(g.subtract(prism(S, L.iL - 0.2, L.iW - 0.2, L.rIn, zTop - 4, zTop))));
    }

    // Openings in the walls.
    const cuts = [...portCuts(L, cfg).filter((c) => c.on), ...userCuts(L, cfg).filter((c) => c.face !== 'top')];
    for (const c of cuts) {
      cut.push(wallCutter(S, L, c));
      if (!cfg.labels) continue;
      // Share the wall with neighbouring labels: each gets up to half the distance to the next one.
      const near = cuts.filter((o) => o !== c && o.face === c.face && (o.label || '').trim()).map((o) => Math.abs(o.u - c.u));
      const t = wallLabel(S, L, c, warn, near.length ? Math.min(...near) - 2 : Infinity);
      if (t) texts.push(t);
    }

    // Mounting.
    if (cfg.mount === 'ears') {
      for (const sx of [-1, 1]) {
        add.push(prismCS(S, S.k(rr(S, 14, 18, 4).translate([sx * (L.oL / 2 + 5), 0])), z0, z0 + 3));
        cut.push(cyl(S, 2.25, z0 - 1, z0 + 4, sx * (L.oL / 2 + 6.5), 0));
      }
    } else if (cfg.mount === 'keyholes') {
      const kf = Math.min(L.f, 2.4);
      if (L.f < 2) warn.push('Keyholes need a floor of 2 mm or more');
      for (const sx of [-1, 1]) {
        const x = sx * L.iL / 4;
        cut.push(cyl(S, 4.4, z0 - 1, floorTop + 1, x, -5));
        cut.push(box3(S, x - 2.25, x + 2.25, -5, 5, z0 - 1, floorTop + 1));
        cut.push(cyl(S, 2.25, z0 - 1, floorTop + 1, x, 5));
        cut.push(box3(S, x - 4.4, x + 4.4, -5, 5, z0 + kf - 0.8, floorTop + 1));
        cut.push(cyl(S, 4.4, z0 + kf - 0.8, floorTop + 1, x, 5));
      }
    } else if (cfg.mount === 'gridfinity') {
      const [nx, ny] = L.gf;
      for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
        add.push(S.k(gfFoot(S).translate([(i - (nx - 1) / 2) * GF, (j - (ny - 1) / 2) * GF, 0])));
      }
      add.push(prism(S, nx * GF - 0.5, ny * GF - 0.5, 3.75, GF_BASE - EPS, GF_BASE + 1.2));
    }

    box = U(S, [box, ...add]);
    if (cut.length) box = S.k(box.subtract(U(S, cut)));
    const parts = [];
    let textSolid = U(S, texts);
    if (textSolid) {
      box = S.k(box.subtract(textSolid));
      textSolid = S.k(textSolid.intersect(prismCS(S, outerCS(S, L), z0, zTop)));
      if (cut.length) textSolid = S.k(textSolid.subtract(U(S, cut)));
    }
    parts.push({ name: 'Box', mesh: toMesh(box), filament: 1 });
    if (textSolid && !textSolid.isEmpty()) parts.push({ name: 'Box labels', mesh: toMesh(textSolid), filament: 2 });
    return { parts, L, warn };
  } finally {
    S.free();
  }
}

// Lid ------------------------------------------------------------------------
/** Built where it sits on the box. forPrint turns it top-down for printing (text on the bed). */
export function buildLid(cfg, { forPrint = false } = {}) {
  const S = new Scope();
  const warn = [];
  try {
    const L = layout(cfg);
    const zt = L.base + L.hRel, lt = L.lidT, ztop = zt + lt;
    let lid = prismCS(S, outerCS(S, L), zt, ztop);
    const cut = [], texts = [], keepOut = [];

    if (cfg.lid === 'screw') {
      for (const p of L.posts) {
        cut.push(cyl(S, 1.7, zt - 1, ztop + 1, p.x, p.y));
        cut.push(cyl(S, 3.2, ztop - 1.4, ztop + 1, p.x, p.y));
        keepOut.push([p.x, p.y, POST + 4, POST + 4]);
      }
    } else {
      const ow = L.iL - 2 * LIP_GAP, od = L.iW - 2 * LIP_GAP, orr = Math.max(0.3, L.rIn - LIP_GAP);
      const hollow = (z1, z2) => prism(S, ow - 2 * LIP_T, od - 2 * LIP_T, Math.max(0.3, orr - LIP_T), z1, z2);
      const lip = S.k(prism(S, ow, od, orr, zt - L.lipH, zt + EPS).subtract(hollow(zt - L.lipH - 1, zt)));
      const ridge = S.k(prism(S, ow + 0.8, od + 0.8, orr + 0.4, zt - 2.9, zt - 2.1).subtract(hollow(zt - 4, zt)));
      lid = U(S, [lid, lip, ridge]);
    }

    // Openings in the lid, and wall openings that reach up into the snap lip.
    const all = [...portCuts(L, cfg).filter((c) => c.on), ...userCuts(L, cfg)];
    for (const c of all) {
      if (c.face === 'top') {
        cut.push(prismCS(S, S.k(shapeCS(S, c).translate([c.u, c.v])), zt - L.lipH - 1, ztop + 1));
        keepOut.push([c.u, c.v, c.w + 6, c.h + 6]);
        const txt = cfg.labels ? (c.label || '').trim() : '';
        if (txt) {
          const T = textCS(S, txt, Math.max(c.w + 10, 20), 3.6);
          if (T) {
            const y = c.v - c.h / 2 - 1.6 - T.h / 2;
            texts.push(prismCS(S, S.k(T.cs.translate([c.u, y])), ztop - TEXT_INSET, ztop));
            keepOut.push([c.u, y, T.w + 6, T.h + 6]);
          }
        }
      } else if (cfg.lid !== 'screw') {
        cut.push(wallCutter(S, L, c));
      }
    }

    // Project name.
    const title = (cfg.title || '').trim();
    if (title) {
      const T = textCS(S, title, L.iL - 14, Math.min(10, L.iW * 0.28));
      if (T) {
        const y = 0;
        texts.push(prismCS(S, S.k(T.cs.translate([0, y])), ztop - TEXT_INSET, ztop));
        keepOut.push([0, y, T.w + 8, T.h + 8]);
      }
    }

    // Vents.
    if (cfg.vents !== 'none') {
      const inset = cfg.lid === 'screw' ? 3 : LIP_T + LIP_GAP + 2;
      const rw = L.iL - 2 * inset, rd = L.iW - 2 * inset;
      if (rw > 8 && rd > 8) {
        // Only whole holes inside the vent area, none under the text or next to openings.
        const free = (x0, x1, y0, y1) => x0 >= -rw / 2 && x1 <= rw / 2 && y0 >= -rd / 2 && y1 <= rd / 2
          && !keepOut.some(([cx, cy, w, h]) => x1 > cx - w / 2 && x0 < cx + w / 2 && y1 > cy - h / 2 && y0 < cy + h / 2);
        const holes = [];
        if (cfg.vents === 'slots') {
          // Slots run left to right and stop short of anything in the way.
          for (let y = -rd / 2 + 1; y + 1 <= rd / 2; y += 5) {
            let x = -rw / 2;
            while (x < rw / 2) {
              let x1 = x;
              while (x1 + 1 <= rw / 2 && free(x, x1 + 1, y, y + 2)) x1 += 1;
              if (x1 - x >= 6) holes.push(S.k(rr(S, x1 - x, 2, 1).translate([(x + x1) / 2, y + 1])));
              x = x1 + 1;
            }
          }
        } else {
          const r = 2.6, px = 6.6, py = px * Math.sqrt(3) / 2, hw = r * Math.sqrt(3) / 2;
          for (let j = 0, y = -rd / 2 + r; y + r <= rd / 2; j++, y += py) {
            for (let x = -rw / 2 + hw + (j % 2 ? px / 2 : 0); x + hw <= rw / 2; x += px) {
              if (free(x - hw, x + hw, y - r, y + r)) holes.push(S.k(S.k(S.k(M.CrossSection.circle(r, 6)).rotate(30)).translate([x, y])));
            }
          }
        }
        const vent = U2(S, holes);
        if (vent && !vent.isEmpty()) cut.push(prismCS(S, vent, zt - 1, ztop + 1));
      }
    }

    if (cut.length) lid = S.k(lid.subtract(U(S, cut)));
    let textSolid = U(S, texts);
    if (textSolid) lid = S.k(lid.subtract(textSolid));

    const place = (m) => (forPrint ? S.k(S.k(m.rotate([180, 0, 0])).translate([0, 0, ztop])) : m);
    const parts = [{ name: 'Lid', mesh: toMesh(place(lid)), filament: 1 }];
    if (textSolid && !textSolid.isEmpty()) parts.push({ name: 'Lid labels', mesh: toMesh(place(textSolid)), filament: 2 });
    return { parts, L, warn };
  } finally {
    S.free();
  }
}

/** Board and connector blocks for the preview (not printed). */
export function ghostBoxes(L, cfg) {
  const z0 = L.base, pcb0 = z0 + L.f + L.sh;
  const boxes = [{ min: [L.bx0, L.by0, pcb0], max: [L.bx0 + L.b.L, L.by0 + L.b.W, pcb0 + PCB], color: '#1f8a4c', opacity: 0.85 }];
  L.b.ports.forEach((p) => {
    const round = p.shape === 'round';
    const h = round ? p.w : p.h, z = pcb0 + PCB + (p.z || 0);
    const depth = 10, o = p.out || 0;
    let min, max;
    if (p.side === 'S' || p.side === 'N') {
      const x = L.bx0 + p.at;
      const y0 = p.side === 'S' ? L.by0 - o : L.by0 + L.b.W - depth + o;
      min = [x - p.w / 2, y0, z]; max = [x + p.w / 2, y0 + depth, z + h];
    } else {
      const y = L.by0 + p.at;
      const x0 = p.side === 'W' ? L.bx0 - o : L.bx0 + L.b.L - depth + o;
      min = [x0, y - p.w / 2, z]; max = [x0 + depth, y + p.w / 2, z + h];
    }
    boxes.push({ min, max, color: '#b8bec8', opacity: 0.9 });
  });
  return boxes;
}
