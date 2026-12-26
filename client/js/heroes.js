// Heroes: smooth, stylised characters built entirely in code, with no art
// files. Each hero is one skinned mesh (body, clothes, face and hair) on a
// 19-bone skeleton, plus rigid pieces carried by the bones: hat, armour vest,
// backpack, weapon and parachute.
//
// createCharacter() keeps the interface the game uses for every player:
// root, setWeapon(), setGear(), muzzle(), update(dt, state), dispose(), and
// the punch / dead fields.
//
// Conventions: a character faces -Z with +X on its right and feet at y = 0.
// Bones have no rotation in the bind pose; arms and legs hang down. A positive
// rotation about X swings a hanging limb forward (and tips the spine back).

import * as THREE from 'three';
import { GeoBuilder } from './scene.js';
import { weaponGeometryOf, MUZZLE_LENGTH, vertexMat } from './models.js';
import { WEAPON_KINDS } from '/shared/items.js';
import { HEROES, OUTFITS, HATS, botSkin } from '/shared/cosmetics.js';

// ------------------------------------------------------------------ bones

export const BONE_NAMES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'upperArmL', 'forearmL', 'handL', 'upperArmR', 'forearmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'eyes', 'tail',
];
const PARENT = [-1, 0, 1, 2, 3, 2, 5, 6, 2, 8, 9, 0, 11, 12, 0, 14, 15, 4, 4];
const HIPS = 0, SPINE = 1, CHEST = 2, NECK = 3, HEAD = 4;
const UARM_L = 5, FARM_L = 6, HAND_L = 7, UARM_R = 8, FARM_R = 9, HAND_R = 10;
const THIGH_L = 11, SHIN_L = 12, FOOT_L = 13, THIGH_R = 14, SHIN_R = 15, FOOT_R = 16;
const EYES = 17, TAIL = 18;

// Bind-pose joint positions (character space) for a hero's build.
function rigOf(hero) {
  const B = hero.build;
  const s = B.height;
  const sh = B.shoulders;
  const hx = B.hips[0] * 0.56;
  const hs = s * 1.1; // heads are a little big, for the stylised look
  const Hc = 1.66 * s; // centre of the skull
  const P = [];
  P[HIPS] = [0, 0.96 * s, 0];
  P[SPINE] = [0, 1.09 * s, 0];
  P[CHEST] = [0, 1.26 * s, 0];
  P[NECK] = [0, 1.46 * s, 0];
  P[HEAD] = [0, 1.545 * s, 0];
  for (const [u, f, h, g] of [[UARM_L, FARM_L, HAND_L, -1], [UARM_R, FARM_R, HAND_R, 1]]) {
    P[u] = [g * sh, 1.405 * s, 0];
    P[f] = [g * (sh + 0.028), 1.125 * s, 0.012];
    P[h] = [g * (sh + 0.045), 0.88 * s, 0];
  }
  for (const [t, k, f, g] of [[THIGH_L, SHIN_L, FOOT_L, -1], [THIGH_R, SHIN_R, FOOT_R, 1]]) {
    P[t] = [g * hx, 0.92 * s, 0];
    P[k] = [g * hx * 0.96, 0.5 * s, 0.006];
    P[f] = [g * hx * 0.94, 0.085 * s, 0.01];
  }
  P[EYES] = [0, Hc + 0.008 * hs, -0.07 * hs];
  P[TAIL] = [0, Hc + 0.04 * hs, 0.1 * hs];
  return { B, s, hs, sh, hx, Hc, P };
}

// Head shape. Rows: [y from the skull centre, half width, depth in front,
// depth behind, centre z], in head units (R.hs). The last row closes the crown.
function headRowsOf(hero) {
  const jaw = hero.build.jaw;
  const jw = Math.sqrt(jaw);
  return [
    [-0.128, 0.014, 0.012, 0.012, -0.05],
    [-0.122, 0.032 * jaw, 0.028, 0.02, -0.05],
    [-0.108, 0.05 * jaw, 0.052, 0.042, -0.04],
    [-0.088, 0.068 * jaw, 0.077, 0.062, -0.028],
    [-0.064, 0.081 * jaw, 0.095, 0.082, -0.016],
    [-0.036, 0.09 * jw, 0.106, 0.096, -0.008],
    [-0.008, 0.097, 0.111, 0.106, -0.002],
    [0.022, 0.1, 0.11, 0.113, 0.002],
    [0.052, 0.098, 0.103, 0.114, 0.005],
    [0.08, 0.088, 0.09, 0.106, 0.008],
    [0.102, 0.068, 0.068, 0.085, 0.01],
    [0.116, 0.04, 0.04, 0.05, 0.01],
    [0.123, 0, 0, 0, 0.01],
  ];
}
const HEAD_TOP = 0.123;
function headRow(rows, dy) {
  if (dy <= rows[0][0]) return rows[0];
  for (let i = 0; i + 1 < rows.length; i++) {
    if (dy <= rows[i + 1][0]) {
      const k = (dy - rows[i][0]) / (rows[i + 1][0] - rows[i][0]);
      return rows[i].map((v, j) => v + (rows[i + 1][j] - v) * k);
    }
  }
  return rows[rows.length - 1];
}
// A point on the head, or on a shell around it (scale, plus extra metres),
// at angle t round the head (3PI/2 is the face) and height dy.
function headPoint(R, rows, t, dy, scale = 1, extra = 0) {
  const [, rx, rzf, rzb, zc] = headRow(rows, dy);
  const c = Math.cos(t);
  const sn = Math.sin(t);
  const hs = R.hs;
  const rz = sn < 0 ? rzf : rzb;
  const grow = Math.min(1, rx * 30) * extra; // no extra at the very top
  return [
    (rx * scale * hs + grow) * c,
    R.Hc + dy * hs * scale + (dy > 0 ? extra * (dy / HEAD_TOP) : 0),
    zc * hs + (rz * scale * hs + grow) * sn,
  ];
}
// Hairlines: [front, sides, back], as heights in head units.
const HAIRLINES = {
  crop: [0.072, 0.025, -0.055],
  fade: [0.078, 0.03, -0.05],
  ponytail: [0.068, 0.005, -0.06],
  bun: [0.07, 0.01, -0.06],
  braid: [0.068, 0.0, -0.06],
  curly: [0.064, -0.005, -0.07],
  bob: [0.055, -0.075, -0.1],
};
const lineOf = ([front, side, back]) => (t) => {
  const fz = Math.sin(t);
  return fz < 0 ? side + (front - side) * (-fz) ** 1.3 : side + (back - side) * fz ** 1.2;
};

// ----------------------------------------------------------------- helpers

const tmpColor = new THREE.Color();
const linCache = new Map();
function lin(hex) {
  let c = linCache.get(hex);
  if (!c) {
    tmpColor.setHex(hex);
    c = [tmpColor.r, tmpColor.g, tmpColor.b];
    linCache.set(hex, c);
  }
  return c;
}
function shade(hex, k) {
  const f = (v) => Math.max(0, Math.min(255, Math.round(v * k)));
  return (f((hex >> 16) & 255) << 16) | (f((hex >> 8) & 255) << 8) | f(hex & 255);
}
function mixHex(a, b, t) {
  const f = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (f(16) << 16) | (f(8) << 8) | f(0);
}
const sstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix2 = (a, b, k) => (k <= 0 ? [[a, 1]] : k >= 1 ? [[b, 1]] : [[a, 1 - k], [b, k]]);
// Angle from straight ahead (-Z) on a loft ring: 0 in front, PI behind.
const fromFront = (t) => {
  const d = (((t - Math.PI * 1.5) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  return d > Math.PI ? Math.PI * 2 - d : d;
};

// Collects triangles with colours and skin weights (up to four bones each).
class Builder {
  // q scales segment counts; far drops the smallest details.
  constructor(q = 1, far = false) {
    this.q = q;
    this.far = far;
    this.pos = [];
    this.col = [];
    this.si = [];
    this.sw = [];
    this.idx = [];
    this.count = 0;
  }

  vert(x, y, z, hex, w) {
    const c = lin(hex);
    this.pos.push(x, y, z);
    this.col.push(c[0], c[1], c[2]);
    const list = typeof w === 'function' ? w(x, y, z) : w;
    let n = 0;
    let tot = 0;
    const si = [0, 0, 0, 0];
    const sw = [0, 0, 0, 0];
    if (list) {
      for (const [b, k] of list) {
        if (k > 1e-4 && n < 4) {
          si[n] = b;
          sw[n] = k;
          tot += k;
          n++;
        }
      }
    }
    if (!tot) {
      sw[0] = 1;
      tot = 1;
    }
    for (let i = 0; i < 4; i++) {
      this.si.push(si[i]);
      this.sw.push(sw[i] / tot);
    }
    return this.count++;
  }

  tri(a, b, c) {
    this.idx.push(a, b, c);
  }

  // Rings stacked along Y. ring: { y, x, z, rx, rz | rzf (front) & rzb (back),
  // n (superellipse power: 2 round, higher is boxier), c (hex or fn(t, x, y, z)) }.
  loft(rings, o = {}) {
    if (rings.length > 1 && rings[0].y > rings[rings.length - 1].y) rings = rings.slice().reverse();
    const S = Math.max(5, Math.round((o.seg ?? 14) * this.q));
    const base = this.count;
    const ringCol = (r, t, x, y, z) => {
      const c = r.c ?? o.c;
      return typeof c === 'function' ? c(t, x, y, z) : c;
    };
    for (const r of rings) {
      const n = r.n ?? o.n ?? 2;
      for (let j = 0; j < S; j++) {
        const t = (j / S) * Math.PI * 2;
        const ct = Math.cos(t);
        const st = Math.sin(t);
        const ex = n === 2 ? ct : Math.sign(ct) * Math.abs(ct) ** (2 / n);
        const ez = n === 2 ? st : Math.sign(st) * Math.abs(st) ** (2 / n);
        const rz = ez < 0 ? r.rzf ?? r.rz : r.rzb ?? r.rz;
        const x = (r.x ?? 0) + r.rx * ex;
        const z = (r.z ?? 0) + rz * ez;
        this.vert(x, r.y, z, ringCol(r, t, x, r.y, z), r.w ?? o.w);
      }
    }
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let j = 0; j < S; j++) {
        const a = base + i * S + j;
        const b = base + i * S + ((j + 1) % S);
        const c = base + (i + 1) * S + ((j + 1) % S);
        const d = base + (i + 1) * S + j;
        this.tri(a, c, b);
        this.tri(a, d, c);
      }
    }
    const cap = (r, ring, dy, up) => {
      const y = r.y + dy;
      const ctr = this.vert(r.x ?? 0, y, r.z ?? 0, ringCol(r, Math.PI * 1.5, r.x ?? 0, y, r.z ?? 0), r.w ?? o.w);
      for (let j = 0; j < S; j++) {
        const a = base + ring * S + j;
        const b = base + ring * S + ((j + 1) % S);
        if (up) this.tri(ctr, b, a);
        else this.tri(ctr, a, b);
      }
    };
    if (o.bot !== undefined && o.bot !== false) cap(rings[0], 0, -(o.bot || 0), false);
    if (o.top !== undefined && o.top !== false) cap(rings[rings.length - 1], rings.length - 1, o.top || 0, true);
  }

  // Ellipsoid, or part of one. t0 / t1: polar range from the top pole
  // (t1 may be a function of the longitude). rot: rotation about the centre.
  ellipsoid(c, r, hex, w, o = {}) {
    if (o.tiny && this.far) return;
    const U = Math.max(5, Math.round((o.u ?? 12) * this.q));
    const V = Math.max(3, Math.round((o.v ?? 8) * this.q));
    const t0 = o.t0 ?? 0;
    const t1f = typeof o.t1 === 'function' ? o.t1 : () => o.t1 ?? Math.PI;
    const closedBottom = typeof o.t1 !== 'function' && (o.t1 ?? Math.PI) >= Math.PI - 1e-6;
    const rot = o.rot;
    const v3 = new THREE.Vector3();
    const put = (nx, ny, nz) => {
      v3.set(r[0] * nx, r[1] * ny, r[2] * nz);
      if (rot) v3.applyMatrix4(rot);
      const x = c[0] + v3.x;
      const y = c[1] + v3.y;
      const z = c[2] + v3.z;
      const col = typeof hex === 'function' ? hex(nx, ny, nz, x, y, z) : hex;
      return this.vert(x, y, z, col, w);
    };
    const top = t0 <= 1e-6 ? put(0, 1, 0) : -1;
    const first = this.count;
    const rowFrom = top >= 0 ? 1 : 0;
    const rowTo = closedBottom ? V - 1 : V;
    for (let i = rowFrom; i <= rowTo; i++) {
      for (let j = 0; j < U; j++) {
        const phi = (j / U) * Math.PI * 2;
        const th = t0 + (t1f(phi) - t0) * (i / V);
        put(Math.sin(th) * Math.cos(phi), Math.cos(th), Math.sin(th) * Math.sin(phi));
      }
    }
    const rows = rowTo - rowFrom + 1;
    const at = (i, j) => first + i * U + (j % U);
    if (top >= 0) for (let j = 0; j < U; j++) this.tri(top, at(0, j + 1), at(0, j));
    for (let i = 0; i + 1 < rows; i++) {
      for (let j = 0; j < U; j++) {
        this.tri(at(i, j), at(i, j + 1), at(i + 1, j + 1));
        this.tri(at(i, j), at(i + 1, j + 1), at(i + 1, j));
      }
    }
    if (closedBottom) {
      const bot = put(0, -1, 0);
      for (let j = 0; j < U; j++) this.tri(bot, at(rows - 1, j), at(rows - 1, j + 1));
    }
  }

  // A surface over (u, v): u wraps round, v runs from a pole (v = 0, a single
  // point, when pole is set) to an open edge (v = 1). fn(u, v) -> [x, y, z].
  sheet(fn, U0, V0, hex, w, pole = true) {
    const U = Math.max(6, Math.round(U0 * this.q));
    const V = Math.max(1, Math.round(V0 * this.q));
    const col = (p) => (typeof hex === 'function' ? hex(p[0], p[1], p[2]) : hex);
    let top = -1;
    if (pole) {
      const p = fn(0, 0);
      top = this.vert(p[0], p[1], p[2], col(p), w);
    }
    const first = this.count;
    const i0 = pole ? 1 : 0;
    for (let i = i0; i <= V; i++) {
      for (let j = 0; j < U; j++) {
        const p = fn(j / U, i / V);
        this.vert(p[0], p[1], p[2], col(p), w);
      }
    }
    const rows = V - i0 + 1;
    const at = (i, j) => first + i * U + (j % U);
    if (pole) for (let j = 0; j < U; j++) this.tri(top, at(0, j + 1), at(0, j));
    for (let i = 0; i + 1 < rows; i++) {
      for (let j = 0; j < U; j++) {
        this.tri(at(i, j), at(i, j + 1), at(i + 1, j + 1));
        this.tri(at(i, j), at(i + 1, j + 1), at(i + 1, j));
      }
    }
  }

  // A three.js primitive, transformed by matrix (no mirroring).
  geometry(g, matrix, hex, w, tiny = false) {
    if (tiny && this.far) {
      g.dispose();
      return;
    }
    const p = g.attributes.position;
    const base = this.count;
    const v3 = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v3.fromBufferAttribute(p, i);
      if (matrix) v3.applyMatrix4(matrix);
      const col = typeof hex === 'function' ? hex(v3.x, v3.y, v3.z) : hex;
      this.vert(v3.x, v3.y, v3.z, col, w);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.idx.push(base + g.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
    g.dispose();
  }

  build(skinned = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    if (skinned) {
      g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.si, 4));
      g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.sw, 4));
    }
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

const M = () => new THREE.Matrix4();
const rotX = (a) => M().makeRotationX(a);
const rotZ = (a) => M().makeRotationZ(a);
const at = (x, y, z) => M().makeTranslation(x, y, z);

// ---------------------------------------------------------- the hero's look

// The hero with an outfit's colours applied.
export function lookOf(heroIndex, outfitIndex) {
  const hero = HEROES[heroIndex] || HEROES[0];
  const o = OUTFITS[outfitIndex];
  if (!o || o.shirt == null) return hero;
  return { ...hero, top: { ...hero.top, color: o.shirt }, bottom: { ...hero.bottom, color: o.pants } };
}

// Hats that cover the top of the head (hair underneath is left out).
const COVERS = { Cap: 1, 'Straw Hat': 1, Helmet: 1 };

const LONG_SLEEVES = { jacket: 1, hoodie: 1, padded: 1, kurta: 1 };

function buildBody(hero, hatName, detail) {
  const R = rigOf(hero);
  const { B, s, hs, sh, hx, Hc } = R;
  const b = new Builder(DETAIL_Q[detail] ?? 1, detail === 'far');
  const seg = 16;
  const top = hero.top;
  const bot = hero.bottom;
  const skin = hero.skin;
  const hair = hero.hair;
  const extras = new Set(hero.extras || []);
  const covered = !!COVERS[hatName];
  const hoodUp = !!top.hood && !hatName;
  const masked = extras.has('mask');
  const [hpx, hpz] = B.hips;
  const [wx, wz] = B.waist;
  const [cx, cz] = B.chest;
  const bust = B.bust || 0;
  const belly = B.belly || 0;
  const neck = B.neck;
  const arm = B.arm * 1.14;
  const leg = B.leg * 1.07;
  const Y = (v) => v * s;

  // --- torso ------------------------------------------------------------
  const waistline = Y(1.0);
  const tunic = top.type === 'kurta';
  const topCol = (t, x, y) => {
    const df = fromFront(t);
    const c = top.color;
    switch (top.type) {
      case 'jacket':
        if (y < Y(1.045)) return top.trim;
        return c;
      case 'tank':
        if (y > Y(1.33) && (df < 0.75 || Math.abs(x) > sh * 0.62)) return skin;
        return c;
      case 'tee':
        if (y > Y(1.28) && y < Y(1.315)) return top.trim;
        return c;
      case 'kurta':
        return c;
      case 'padded': {
        const band = (y / s) % 0.07;
        if (y < Y(1.04)) return top.trim;
        return band < 0.012 ? shade(c, 0.78) : c;
      }
      case 'shirt':
        return c;
      case 'hoodie':
        if (y < Y(1.035)) return top.trim === 0xd23b3b ? shade(c, 0.9) : top.trim;
        return c;
      default:
        return c;
    }
  };
  const torsoCol = (t, x, y, z) => (y < waistline && !tunic ? bot.color : topCol(t, x, y, z));
  const torsoW = (x, y) => {
    const yy = y / s;
    let w;
    if (yy < 1.0) {
      w = [[HIPS, 1]];
      if (yy < 0.95) {
        const k = sstep(0.95, 0.85, yy) * 0.45;
        w = [[HIPS, 1 - k], [x < 0 ? THIGH_L : THIGH_R, k]];
      }
    } else if (yy < 1.12) w = mix2(HIPS, SPINE, sstep(1.0, 1.12, yy));
    else if (yy < 1.27) w = mix2(SPINE, CHEST, sstep(1.12, 1.27, yy));
    else w = [[CHEST, 1]];
    if (yy > 1.3) {
      const k = sstep(sh * 0.5, sh * 0.95, Math.abs(x)) * sstep(1.3, 1.42, yy) * 0.45;
      if (k > 0) w = w.map(([bn, v]) => [bn, v * (1 - k)]).concat([[x < 0 ? UARM_L : UARM_R, k]]);
    }
    if (yy > 1.46) w = mix2(CHEST, NECK, sstep(1.46, 1.5, yy));
    return w;
  };
  const neckTop = top.type === 'tank' || top.type === 'tee' || top.type === 'shirt' ? skin : null;
  // [y, rx, rz front, rz back, superellipse power]
  const torsoProfile = [
    [0.86, hpx * 0.5, hpz * 0.45, hpz * 0.6, 2],
    [0.9, hpx * 0.86, hpz * 0.64, hpz * 0.82, 2],
    [0.96, hpx, hpz * 0.84, hpz * 1.02, 2],
    [1.02, (hpx + wx) / 2, (hpz + wz) / 2 + belly * 0.6, (hpz + wz) / 2, 2],
    [1.08, wx, wz + belly, wz * 0.96, 2],
    [1.15, (wx + cx) / 2, (wz + cz) / 2 + belly * 0.6 + bust * 0.3, ((wz + cz) / 2) * 0.97, 2],
    [1.23, cx, cz + bust, cz * 0.98, 2],
    [1.31, cx * 1.04, cz + bust * 0.75, cz, 2.2],
    [1.375, sh * 0.97, cz * 0.92, cz * 0.95, 2.6],
    [1.425, sh * 0.88, cz * 0.78, cz * 0.82, 2.6],
    [1.458, sh * 0.6, cz * 0.56, cz * 0.6, 2.2],
    [1.485, neck * 1.25, neck * 1.15, neck * 1.2, 2],
  ];
  const cuts = [];
  if (!tunic) cuts.push(waistline / s);
  if (top.type === 'jacket') cuts.push(1.045);
  if (top.type === 'tee') cuts.push(1.28, 1.315);
  if (top.type === 'tank') cuts.push(1.33);
  if (top.type === 'hoodie') cuts.push(1.035);
  if (top.type === 'padded') cuts.push(1.04);
  const torsoAt = (yy) => {
    const T = torsoProfile;
    for (let i = 0; i + 1 < T.length; i++) {
      const a = T[i];
      const z = T[i + 1];
      if (yy >= a[0] && yy <= z[0]) {
        const k = (yy - a[0]) / (z[0] - a[0]);
        return a.map((v, j) => v + (z[j] - v) * k);
      }
    }
    return yy < T[0][0] ? T[0] : T[T.length - 1];
  };
  const torsoYs = torsoProfile.map((r) => r[0]);
  for (const cut of cuts) torsoYs.push(cut - 0.003, cut + 0.003);
  torsoYs.sort((p, q) => p - q);
  b.loft(torsoYs.map((yy, i) => {
    const [, rx, rzf, rzb, n] = torsoAt(yy);
    const ring = { y: Y(yy), rx, rzf, rzb, n };
    if (i === torsoYs.length - 1 && neckTop) ring.c = neckTop;
    return ring;
  }), { seg: 20, c: torsoCol, w: torsoW, bot: 0.012, top: 0 });

  // Front openings: a strip that follows the chest.
  const placket = (y0, y1, half, col, depth = 0.004) => {
    const ys = torsoYs.filter((yy) => yy > y0 && yy < y1);
    ys.unshift(y0);
    ys.push(y1);
    b.loft(ys.map((yy) => {
      const [, , rzf] = torsoAt(yy);
      return { y: Y(yy), z: -rzf + depth * 0.3, rx: half, rz: depth };
    }), { seg: 6, c: col, w: torsoW, bot: 0.002, top: 0.002 });
  };
  if (top.type === 'jacket') {
    placket(1.045, 1.43, 0.026, top.inner);
    placket(1.045, 1.43, 0.0045, top.trim, 0.006);
  }
  if (top.type === 'kurta') placket(1.22, 1.46, 0.014, top.trim);
  if (top.type === 'shirt') {
    placket(1.0, 1.45, 0.011, shade(top.color, 0.86));
    for (const yy of [1.12, 1.22, 1.32, 1.41]) {
      const [, , rzf] = torsoAt(yy);
      b.ellipsoid([0, Y(yy), -rzf - 0.004], [0.006, 0.006, 0.003], 0xf2efe6, torsoW, { u: 6, v: 3, tiny: true });
    }
  }

  // Belt.
  if (!tunic && top.type !== 'hoodie' && top.type !== 'padded') {
    const bx = (hpx + wx) / 2 + 0.008;
    const bz = (hpz + wz) / 2 + 0.008;
    b.loft([
      { y: Y(0.985), rx: bx, rzf: bz + belly * 0.5, rzb: bz },
      { y: Y(1.03), rx: bx, rzf: bz + belly * 0.6, rzb: bz },
    ], { seg, c: 0x2b2420, w: [[HIPS, 1]] });
    b.ellipsoid([0, Y(1.008), -(bz + belly * 0.55) - 0.004], [0.022, 0.017, 0.008], 0xc9b27a, [[HIPS, 1]], { u: 8, v: 4, tiny: true });
  }

  // Kurta: a long tunic over the trousers.
  if (tunic) {
    const skirtW = (x, y) => {
      const k = sstep(1.0 * s, 0.62 * s, y) * 0.55;
      const kl = k * sstep(0.03, -0.03, x);
      const kr = k * sstep(-0.03, 0.03, x);
      return [[HIPS, 1 - k], [THIGH_L, kl], [THIGH_R, kr]];
    };
    b.loft([
      { y: Y(0.6), rx: hpx * 1.42, rzf: hpz * 1.62, rzb: hpz * 1.68, c: top.trim },
      { y: Y(0.63), rx: hpx * 1.4, rzf: hpz * 1.58, rzb: hpz * 1.64, c: top.trim },
      { y: Y(0.645), rx: hpx * 1.39, rzf: hpz * 1.56, rzb: hpz * 1.62 },
      { y: Y(0.8), rx: hpx * 1.32, rzf: hpz * 1.42, rzb: hpz * 1.48 },
      { y: Y(0.93), rx: hpx * 1.2, rzf: hpz * 1.2, rzb: hpz * 1.28 },
      { y: Y(1.04), rx: (hpx + wx) / 2 + 0.01, rzf: (hpz + wz) / 2 + 0.01, rzb: (hpz + wz) / 2 + 0.01 },
    ], { seg, c: top.color, w: skirtW });
  }

  // --- neck and collars ------------------------------------------------------
  const neckW = (x, y) => {
    const yy = y / s;
    if (yy < 1.5) return mix2(CHEST, NECK, sstep(1.44, 1.5, yy));
    return mix2(NECK, HEAD, sstep(1.53, 1.6, yy));
  };
  b.loft([
    { y: Y(1.44), rx: neck * 1.1, rz: neck * 1.05 },
    { y: Y(1.52), rx: neck, rz: neck * 0.98 },
    { y: Y(1.6), rx: neck * 0.95, rz: neck * 0.95 },
  ], { seg: 12, c: skin, w: neckW });
  const collar = (rx0, rx1, y0, y1, col) => b.loft([
    { y: Y(y0), rx: rx0, rzf: rx0 * 0.95, rzb: rx0 },
    { y: Y(y1), rx: rx1, rzf: rx1 * 0.95, rzb: rx1 },
  ], { seg: 14, c: col, w: neckW });
  if (top.type === 'jacket') collar(neck * 1.7, neck * 1.45, 1.44, 1.53, top.trim);
  if (top.type === 'padded') collar(neck * 1.8, neck * 1.55, 1.43, 1.53, top.color);
  if (top.type === 'kurta') collar(neck * 1.35, neck * 1.25, 1.46, 1.51, top.trim);
  if (top.type === 'tee' || top.type === 'tank') collar(neck * 1.32, neck * 1.27, 1.465, 1.485, top.trim);
  if (top.type === 'shirt') {
    for (const g of [-1, 1]) {
      b.ellipsoid([g * neck * 0.9, Y(1.47), -neck * 0.95], [0.038, 0.012, 0.03], top.trim, neckW,
        { u: 8, v: 4, rot: rotZ(g * 0.5) });
    }
  }
  if (top.type === 'hoodie' && !hoodUp) {
    // Hood lying behind the neck.
    b.ellipsoid([0, Y(1.455), cz * 0.95], [0.12, 0.058, 0.07], shade(top.color, 0.9), [[CHEST, 1]], { u: 12, v: 6 });
  }
  if (top.type === 'hoodie') {
    b.ellipsoid([0, Y(1.1), -(wz + belly) - 0.012], [0.1, 0.05, 0.018], shade(top.color, 0.92), [[SPINE, 1]], { u: 10, v: 5 });
    for (const g of b.far ? [] : [-1, 1]) {
      b.loft([
        { y: Y(1.33), x: g * 0.035, z: -(cz + bust) - 0.008, rx: 0.006, rz: 0.006 },
        { y: Y(1.43), x: g * 0.04, z: -cz * 0.8 - 0.006, rx: 0.006, rz: 0.006 },
      ], { seg: 5, c: top.trim, w: [[CHEST, 1]], bot: 0.006 });
    }
  }

  // --- head --------------------------------------------------------------
  // One smooth loft from chin to crown. Rows: [y from the skull centre,
  // half width, depth in front, depth behind, centre z], in head units.
  const hu = 20;
  const headW = [[HEAD, 1]];
  const jaw = B.jaw;
  const rows = headRowsOf(hero);
  const HEAD_ROWS = rows.slice(0, -1);
  const headRow1 = (dy) => headRow(rows, dy);
  // z of the face surface at (x, y) in world units.
  const zs = (x, y) => {
    const [, rx, rzf, , zc] = headRow1((y - Hc) / hs);
    return (zc - rzf * Math.sqrt(Math.max(0, 1 - (x / hs / rx) ** 2))) * hs;
  };
  const headRings = (from, to, scale, extra) => HEAD_ROWS.filter((r) => r[0] >= from && r[0] <= to).map(([dy, rx, rzf, rzb, zc]) => ({
    y: Hc + dy * hs, z: zc * hs, rx: rx * hs * scale + extra, rzf: rzf * hs * scale + extra, rzb: rzb * hs * scale + extra,
  }));
  b.loft(headRings(-1, 1, 1, 0), { seg: hu, c: skin, w: headW, bot: 0.002 * hs, top: 0.007 * hs });
  if (!masked) {
    const ny = Hc - 0.022 * hs;
    b.ellipsoid([0, ny, zs(0, ny) + 0.008 * hs], [0.015 * hs, 0.03 * hs, 0.02 * hs], shade(skin, 0.97), headW, { u: 8, v: 6 });
    const ty = Hc - 0.045 * hs;
    b.ellipsoid([0, ty, zs(0, ty) + 0.004 * hs], [0.018 * hs, 0.014 * hs, 0.015 * hs], shade(skin, 0.99), headW, { u: 8, v: 5, tiny: true });
  }
  for (const g of [-1, 1]) {
    b.ellipsoid([g * 0.099 * hs, Hc - 0.012 * hs, 0.012 * hs], [0.016 * hs, 0.032 * hs, 0.022 * hs], shade(skin, 0.93), headW, { u: 8, v: 6 });
  }
  // Eyes: white, iris, pupil, a highlight and a lash line; the eyes bone
  // squashes them shut to blink.
  const eyeW = [[EYES, 1]];
  for (const g of [-1, 1]) {
    const ex = g * 0.038 * hs;
    const ey = Hc + 0.008 * hs;
    const z0 = zs(ex, ey);
    b.ellipsoid([ex, ey, z0 + 0.005], [0.023 * hs, 0.021 * hs, 0.011 * hs], 0xf6f3ee, eyeW, { u: 12, v: 7 });
    b.ellipsoid([ex, ey - 0.001, z0 - 0.0035], [0.0138 * hs, 0.015 * hs, 0.0045], hero.eyes, eyeW, { u: 12, v: 6 });
    b.ellipsoid([ex, ey - 0.001, z0 - 0.0068], [0.0068 * hs, 0.0074 * hs, 0.0026], 0x0b0b0d, eyeW, { u: 8, v: 4, tiny: true });
    b.ellipsoid([ex - g * 0.0045, ey + 0.0055, z0 - 0.0089], [0.003, 0.003, 0.0012], 0xffffff, eyeW, { u: 6, v: 3, tiny: true });
    b.ellipsoid([ex, ey + 0.0178 * hs, z0 - 0.0005], [0.0245 * hs, 0.0036 * hs, 0.009 * hs], shade(hair.color, 0.8), eyeW, { u: 10, v: 4, rot: rotZ(-g * 0.06), tiny: true });
    // Eyebrow.
    const by = Hc + 0.045 * hs;
    const bx = g * 0.042 * hs;
    b.ellipsoid([bx, by, zs(bx, by) - 0.003], [0.025 * hs, (0.0042 + 0.0022 * B.brow) * hs, 0.007 * hs],
      hair.style === 'bald' ? 0x1c1612 : hair.color, headW, { u: 8, v: 4, rot: rotZ(-g * (0.1 + 0.06 * B.brow)) });
  }
  if (!masked) {
    const lip = mixHex(skin, 0x8a3a3e, 0.5);
    const my = Hc - 0.068 * hs;
    const mz = zs(0, my) + 0.002 - (hair.beard ? 0.012 : 0);
    b.ellipsoid([0, my + 0.002 * hs, mz], [0.023 * hs, 0.005 * hs, 0.006 * hs], shade(lip, 0.72), headW, { u: 10, v: 4 });
    b.ellipsoid([0, my - 0.005 * hs, mz + 0.001], [0.017 * hs, 0.005 * hs, 0.006 * hs], lip, headW, { u: 8, v: 4, tiny: true });
  }

  // --- hair ----------------------------------------------------------------
  // Hair is a shell that follows the head, from the hairline to the crown,
  // plus volume on top and the style's own pieces.
  const hc = hair.color;
  const hv = 9;
  const shell = (line, scale, extra, col, V = hv) => b.sheet((u, v) => {
    const t = u * Math.PI * 2;
    return headPoint(R, rows, t, HEAD_TOP - (HEAD_TOP - line(t)) * v, scale, extra);
  }, hu, V, col, headW);
  const hl = HAIRLINES[hair.style];
  const tailW = [[TAIL, 1]];
  const back = (dy, scale = 1, extra = 0) => headPoint(R, rows, Math.PI / 2, dy, scale, extra);
  if (hl) {
    let col = hc;
    if (hair.style === 'fade') col = (x, y) => (y < Hc + 0.035 * hs ? mixHex(hc, skin, 0.4) : hc);
    if (hair.style === 'curly') col = (x, y, z) => ((Math.round(x * 260) + Math.round(z * 210) + Math.round(y * 170)) % 5 === 0 ? mixHex(hc, 0xb0aaa4, 0.6) : hc);
    shell(lineOf(hl), hair.style === 'bob' ? 1.06 : 1.045, hair.style === 'bob' ? 0.008 : 0.003, col);
  }
  switch (covered ? hair.style + ':covered' : hair.style) {
    case 'crop':
      shell(lineOf([0.074, 0.06, 0.035]), 1.1, 0.004, hc, 6);
      break;
    case 'fade':
      shell(lineOf([0.08, 0.068, 0.045]), 1.13, 0.004, hc, 6);
      break;
    case 'bun': {
      const p = back(0.07, 1.05, 0.004);
      b.ellipsoid([0, p[1] + 0.012 * hs, p[2] - 0.012 * hs], [0.052 * hs, 0.046 * hs, 0.05 * hs], hc, headW, { u: 12, v: 8 });
      b.ellipsoid([0, p[1] - 0.012 * hs, p[2] - 0.016 * hs], [0.042 * hs, 0.012 * hs, 0.04 * hs], shade(hc, 0.7), headW, { u: 10, v: 4 });
      break;
    }
    case 'curly':
      for (let i = 0; i < (b.far ? 9 : 22); i++) {
        const t = i * 2.39996;
        const k = (i * 0.618034) % 1;
        const line = lineOf(hl)(t);
        const dy = line + 0.012 + (HEAD_TOP - line - 0.02) * k;
        const p = headPoint(R, rows, t, dy, 1.06, 0.004);
        b.ellipsoid(p, [0.03 * hs, 0.027 * hs, 0.03 * hs], i % 3 === 0 ? mixHex(hc, 0xb0aaa4, 0.5) : hc, headW, { u: 8, v: 5 });
      }
      break;
    default:
  }
  if (hair.style === 'ponytail') {
    const p = back(0.035, 1.05, 0.003);
    b.ellipsoid([0, p[1], p[2] + 0.004], [0.026 * hs, 0.022 * hs, 0.018 * hs], shade(hc, 0.7), tailW, { u: 8, v: 5 });
    const z0 = p[2] + 0.008;
    b.loft([
      { y: p[1] + 0.012 * hs, z: z0, rx: 0.028 * hs, rz: 0.026 * hs },
      { y: p[1] - 0.035 * hs, z: z0 + 0.026 * hs, rx: 0.034 * hs, rz: 0.03 * hs },
      { y: p[1] - 0.095 * hs, z: z0 + 0.04 * hs, rx: 0.032 * hs, rz: 0.028 * hs },
      { y: p[1] - 0.155 * hs, z: z0 + 0.042 * hs, rx: 0.026 * hs, rz: 0.023 * hs },
      { y: p[1] - 0.205 * hs, z: z0 + 0.035 * hs, rx: 0.016 * hs, rz: 0.015 * hs },
    ], { seg: 10, c: hc, w: tailW, bot: 0.03 * hs, top: 0.005 });
  }
  if (hair.style === 'braid') {
    const p = back(-0.03, 1.05, 0.003);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const k = i / (n - 1);
      const r = (0.03 - 0.012 * k) * hs;
      b.ellipsoid([0, p[1] - k * 0.33 * hs, p[2] + (0.012 + 0.045 * k) * hs], [r, r * 1.3, r * 0.9], i % 2 ? shade(hc, 0.85) : hc, tailW, { u: 8, v: 5 });
    }
    b.ellipsoid([0, p[1] - 0.355 * hs, p[2] + 0.06 * hs], [0.012 * hs, 0.01 * hs, 0.012 * hs], hero.top.trim, tailW, { u: 6, v: 4 });
  }
  if (hair.moustache) {
    const my = Hc - 0.053 * hs;
    b.ellipsoid([0, my, zs(0, my) + 0.003], [0.031 * hs, 0.008 * hs, 0.012 * hs], hc, headW, { u: 10, v: 4 });
  }
  if (hair.beard) {
    // A shell over the lower face; it fades to skin behind the jaw.
    const beardC = (t) => (fromFront(t) < 1.85 ? hc : skin);
    b.loft(headRings(-1, -0.03, 1.07, 0.002), { seg: hu, c: beardC, w: headW, bot: 0.004 * hs });
    const my = Hc - 0.052 * hs;
    b.ellipsoid([0, my, zs(0, my) - 0.004], [0.034 * hs, 0.01 * hs, 0.014 * hs], hc, headW, { u: 10, v: 4 });
  }
  if (masked) {
    b.loft(headRings(-1, -0.008, 1.06, 0.002), { seg: hu, c: 0x1d1f24, w: headW, bot: 0.004 * hs });
  }
  if (hoodUp) {
    // Hood up: a shell over the head with an opening for the face.
    b.ellipsoid([0, Hc + 0.008 * hs, 0.014 * hs], [0.128 * hs, 0.145 * hs, 0.138 * hs], shade(top.color, 0.95),
      (x, y) => mix2(NECK, HEAD, sstep(Y(1.52), Y(1.58), y)), { u: hu, v: 12, rot: rotX(-Math.PI / 2), t0: 0.82 });
  }

  // --- arms ----------------------------------------------------------------
  const sleeve = LONG_SLEEVES[top.type] ? 0.89 : top.type === 'tee' ? 1.265 : top.type === 'shirt' ? 1.12 : 2;
  const cuffCol = top.type === 'jacket' || top.type === 'hoodie' || top.type === 'tee' ? top.trim : shade(top.color, 0.9);
  const gloves = extras.has('gloves');
  const handCol = gloves ? 0x2a2a2a : skin;
  for (const [u, f, h, g] of [[UARM_L, FARM_L, HAND_L, -1], [UARM_R, FARM_R, HAND_R, 1]]) {
    const P = R.P;
    const xAt = (y) => {
      if (y >= P[u][1]) return P[u][0] * 0.95;
      if (y >= P[f][1]) return P[u][0] + (P[f][0] - P[u][0]) * ((P[u][1] - y) / (P[u][1] - P[f][1]));
      return P[f][0] + (P[h][0] - P[f][0]) * ((P[f][1] - y) / (P[f][1] - P[h][1]));
    };
    const zAt = (y) => (y >= P[f][1] ? P[f][2] * ((P[u][1] - Math.min(P[u][1], y)) / (P[u][1] - P[f][1])) : P[f][2] * ((y - P[h][1]) / (P[f][1] - P[h][1])));
    const armW = (x, y) => {
      const yy = y / s;
      if (yy > 1.38) return mix2(u, CHEST, sstep(1.38, 1.48, yy) * 0.5);
      if (yy > 1.2) return [[u, 1]];
      if (yy > 1.05) return mix2(u, f, sstep(1.2, 1.05, yy));
      if (yy > 0.905) return [[f, 1]];
      return mix2(f, h, sstep(0.905, 0.87, yy));
    };
    const prof = [[1.448, 0.45], [1.432, 0.92], [1.4, 1.12], [1.34, 1.1], [1.27, 1.0], [1.19, 0.9], [1.125, 0.84], [1.06, 0.95], [0.98, 0.86], [0.91, 0.68], [0.872, 0.6]];
    const rAt = (yy) => {
      for (let i = 0; i + 1 < prof.length; i++) {
        const [y0, r0] = prof[i];
        const [y1, r1] = prof[i + 1];
        if (yy <= y0 && yy >= y1) return r0 + (r1 - r0) * ((y0 - yy) / (y0 - y1));
      }
      return prof[prof.length - 1][1];
    };
    const ys = prof.map((p) => p[0]);
    if (sleeve < 1.5) ys.push(sleeve + 0.006, sleeve - 0.002, sleeve - 0.006);
    if (sleeve < 1 && sleeve > 0.88) ys.push(sleeve + 0.045);
    ys.sort((p, q) => q - p);
    const rings = [];
    for (const yy of ys) {
      let c = yy > sleeve ? top.color : skin;
      let r = rAt(yy) * arm;
      if (sleeve < 1.5 && yy > sleeve && yy < sleeve + 0.05) {
        c = cuffCol;
        r *= 1.12;
      }
      if (top.type === 'shirt' && yy > sleeve && yy < sleeve + 0.05) r *= 1.1;
      if (yy <= sleeve && yy < 0.92 && gloves) c = handCol;
      if (sleeve >= 1.5 && yy > 1.4) c = top.type === 'tank' && yy > 1.44 ? skin : skin;
      rings.push({ y: Y(yy), x: xAt(Y(yy)), z: zAt(Y(yy)), rx: r, rz: r * 0.96, c });
    }
    b.loft(rings, { seg: 10, w: armW, top: 0.006 * s });
    // Fist (palm facing the body), thumb in front.
    const hX = P[h][0];
    const handW = [[h, 1]];
    b.ellipsoid([hX + g * 0.002, Y(0.826), -0.006], [0.027 * s, 0.05 * s, 0.043 * s], handCol, handW, { u: 10, v: 7 });
    b.ellipsoid([hX - g * 0.004, Y(0.8), -0.012], [0.03 * s, 0.026 * s, 0.04 * s], shade(handCol, 0.97), handW, { u: 8, v: 5 });
    b.ellipsoid([hX - g * 0.012, Y(0.838), -0.04 * s], [0.014 * s, 0.03 * s, 0.015 * s], handCol, handW, { u: 8, v: 5, rot: rotX(-0.35) });
    if (extras.has('wristbands')) {
      b.loft([{ y: Y(0.9), x: xAt(Y(0.9)), z: 0, rx: arm * 0.82, rz: arm * 0.8 }, { y: Y(0.94), x: xAt(Y(0.94)), z: 0, rx: arm * 0.86, rz: arm * 0.84 }],
        { seg: 10, c: top.trim, w: [[f, 1]] });
    }
    if (extras.has('bangles') && !b.far) {
      for (const yy of [0.895, 0.915]) {
        b.loft([{ y: Y(yy), x: xAt(Y(yy)), z: 0, rx: arm * 0.78, rz: arm * 0.76 }, { y: Y(yy + 0.008), x: xAt(Y(yy)), z: 0, rx: arm * 0.78, rz: arm * 0.76 }],
          { seg: 10, c: 0xe0b44c, w: [[f, 1]] });
      }
    }
    if (extras.has('medic') && g < 0) {
      const ax = xAt(Y(1.3)) + g * arm * 1.02;
      b.geometry(new THREE.BoxGeometry(0.006, 0.05, 0.016), at(ax, Y(1.3), 0), 0xd23b3b, [[u, 1]], true);
      b.geometry(new THREE.BoxGeometry(0.006, 0.016, 0.05), at(ax, Y(1.3), 0), 0xd23b3b, [[u, 1]], true);
    }
  }

  // --- legs and shoes ---------------------------------------------------------
  const P = R.P;
  const cloth = bot.color;
  const hem = bot.type === 'shorts' ? 0.62 : bot.type === 'capri' ? 0.3 : 0;
  for (const [t, k, f, g] of [[THIGH_L, SHIN_L, FOOT_L, -1], [THIGH_R, SHIN_R, FOOT_R, 1]]) {
    const xAt = (y) => {
      if (y >= P[t][1] - 0.04) return P[t][0] * (0.94 - 0.14 * sstep(P[t][1] - 0.04, P[t][1] + 0.06, y));
      if (y >= P[k][1]) return P[t][0] + (P[k][0] - P[t][0]) * ((P[t][1] - y) / (P[t][1] - P[k][1]));
      return P[k][0] + (P[f][0] - P[k][0]) * ((P[k][1] - y) / (P[k][1] - P[f][1]));
    };
    const legW = (x, y) => {
      const yy = y / s;
      if (yy > 0.93) return mix2(t, HIPS, sstep(0.93, 1.0, yy) * 0.6);
      if (yy > 0.58) return [[t, 1]];
      if (yy > 0.42) return mix2(t, k, sstep(0.58, 0.44, yy));
      if (yy > 0.15) return [[k, 1]];
      return mix2(k, f, sstep(0.15, 0.1, yy));
    };
    const prof = [[1.0, 1.25], [0.93, 1.45], [0.84, 1.3], [0.72, 1.15], [0.6, 0.98], [0.5, 0.86], [0.42, 0.93], [0.32, 0.9], [0.22, 0.7], [0.13, 0.56], [0.09, 0.52]];
    const ys = prof.map((p) => p[0]);
    if (hem) ys.push(hem + 0.006, hem - 0.002, hem - 0.006, hem + 0.04);
    if (bot.type === 'joggers') ys.push(0.16, 0.12);
    if (bot.socks) ys.push(0.26, 0.255);
    ys.sort((p, q) => q - p);
    const rAt = (yy) => {
      for (let i = 0; i + 1 < prof.length; i++) {
        const [y0, r0] = prof[i];
        const [y1, r1] = prof[i + 1];
        if (yy <= y0 && yy >= y1) return r0 + (r1 - r0) * ((y0 - yy) / (y0 - y1));
      }
      return prof[prof.length - 1][1];
    };
    const rings = [];
    for (const yy of ys) {
      let c = !hem || yy > hem ? cloth : skin;
      let r = rAt(yy) * leg;
      if (hem && yy > hem && yy < hem + 0.045) {
        r *= bot.type === 'capri' ? 1.16 : 1.1;
        c = bot.type === 'capri' ? shade(cloth, 0.92) : cloth;
      }
      if (bot.type === 'joggers' && yy >= 0.12 && yy <= 0.16) {
        c = shade(cloth, 0.75);
        r *= 0.95;
      }
      if (bot.socks && yy < 0.26 && yy <= hem) c = bot.socks;
      if (bot.type === 'jeans' && Math.abs(yy - 0.13) < 0.035) c = shade(cloth, 0.85);
      rings.push({ y: Y(yy), x: xAt(Y(yy)), z: yy < 0.5 ? 0.004 : 0, rx: r, rzf: r * 0.98, rzb: r * 1.04, c });
    }
    b.loft(rings, { seg: 12, w: legW, bot: 0 });
    if (bot.type === 'cargo') {
      b.geometry(new THREE.BoxGeometry(0.018, 0.1, 0.07), at(xAt(Y(0.7)) + g * leg * 1.12, Y(0.7), 0), shade(cloth, 0.88), [[t, 1]]);
    }
    if (bot.type === 'work') {
      b.ellipsoid([xAt(Y(0.5)), Y(0.5), -leg * 0.86], [leg * 0.8, 0.05, 0.022], 0x2b2b2b, mix2(t, k, 0.5), { u: 8, v: 5 });
    }
    // Shoe on the foot bone.
    const fx = P[f][0];
    const footW = [[f, 1]];
    const sh0 = hero.shoes;
    const tall = sh0.type === 'boots' ? 0.19 : sh0.type === 'hightops' ? 0.16 : 0;
    if (sh0.type === 'sandals') {
      b.ellipsoid([fx, 0.04, -0.03], [0.041, 0.034, 0.108], skin, footW, { u: 10, v: 6 });
      b.loft([{ y: 0, x: fx, z: -0.032, rx: 0.048, rz: 0.122, n: 3 }, { y: 0.016, x: fx, z: -0.032, rx: 0.048, rz: 0.122, n: 3 }],
        { seg: 12, c: sh0.sole, w: footW, bot: 0, top: 0 });
      for (const zz of [-0.075, 0.0]) {
        b.loft([{ y: 0.03, x: fx, z: zz, rx: 0.045, rz: 0.03 }, { y: 0.045, x: fx, z: zz, rx: 0.044, rz: 0.03 }], { seg: 10, c: sh0.color, w: footW });
      }
    } else {
      const upper = (nx, ny, nz) => (ny > 0.55 && nz < -0.1 && Math.abs(nx) < 0.5 ? shade(sh0.color, sh0.color > 0x888888 ? 0.9 : 1.4) : sh0.color);
      b.ellipsoid([fx, 0.058, -0.034], [0.048, 0.054, 0.12], upper, footW, { u: 12, v: 7, t1: 1.9 });
      b.loft([{ y: 0, x: fx, z: -0.034, rx: 0.052, rz: 0.13, n: 3.2 }, { y: sh0.type === 'boots' ? 0.034 : 0.026, x: fx, z: -0.034, rx: 0.053, rz: 0.131, n: 3.2 }],
        { seg: 14, c: sh0.sole, w: footW, bot: 0, top: 0 });
      if (tall) {
        b.loft([
          { y: 0.06, x: fx, z: 0.0, rx: 0.05, rz: 0.055 },
          { y: tall, x: fx, z: 0.004, rx: 0.047, rz: 0.05 },
          { y: tall + 0.006, x: fx, z: 0.004, rx: 0.049, rz: 0.052, c: sh0.type === 'hightops' ? sh0.sole : shade(sh0.color, 0.8) },
        ], { seg: 12, c: sh0.color, w: (x, y) => (y > 0.12 ? mix2(f, k, sstep(0.12, tall, y) * 0.6) : footW) });
      }
    }
  }

  // --- accessories ---------------------------------------------------------------
  if (extras.has('goggles') && !covered) {
    const gy = Hc + 0.062 * hs;
    b.geometry(new THREE.TorusGeometry(0.112 * hs, 0.008, 6, 24), M().makeTranslation(0, gy, 0.008).multiply(rotX(Math.PI / 2 + 0.12)), 0x2b2b2b, headW);
    for (const g of [-1, 1]) {
      b.ellipsoid([g * 0.04 * hs, gy - 0.002, zs(g * 0.04 * hs, gy) - 0.012], [0.032 * hs, 0.023 * hs, 0.014], 0x2b2b2b, headW, { u: 10, v: 6 });
      b.ellipsoid([g * 0.04 * hs, gy - 0.002, zs(g * 0.04 * hs, gy) - 0.02], [0.025 * hs, 0.017 * hs, 0.009], 0xf29a2e, headW, { u: 10, v: 6 });
    }
  }
  if (extras.has('glasses')) {
    const gy = Hc + 0.006 * hs;
    for (const g of [-1, 1]) {
      b.geometry(new THREE.TorusGeometry(0.02 * hs, 0.0028, 5, 14), at(g * 0.037 * hs, gy, zs(g * 0.037 * hs, gy) - 0.016), 0x3a2a22, headW);
      b.geometry(new THREE.BoxGeometry(0.004, 0.004, 0.1 * hs), at(g * 0.062 * hs, gy + 0.004, -0.045 * hs), 0x3a2a22, headW);
    }
    b.geometry(new THREE.BoxGeometry(0.03 * hs, 0.004, 0.004), at(0, gy + 0.004, zs(0, gy) - 0.02), 0x3a2a22, headW);
  }
  if (extras.has('earrings')) {
    for (const g of [-1, 1]) b.ellipsoid([g * 0.103 * hs, Hc - 0.045 * hs, 0.006], [0.007, 0.007, 0.007], 0xe0b44c, headW, { u: 6, v: 4, tiny: true });
  }
  if (extras.has('headphones') && !covered) {
    const hw = 0.112 * hs;
    b.geometry(new THREE.TorusGeometry(hw, 0.007, 6, 18, Math.PI), at(0, Hc - 0.004 * hs, 0.012 * hs), 0x22252b, headW);
    for (const g of [-1, 1]) {
      b.ellipsoid([g * (hw - 0.002), Hc - 0.012 * hs, 0.01 * hs], [0.016, 0.034 * hs, 0.032 * hs], 0x22252b, headW, { u: 10, v: 6 });
      b.ellipsoid([g * (hw + 0.012), Hc - 0.012 * hs, 0.01 * hs], [0.006, 0.024 * hs, 0.022 * hs], top.trim, headW, { u: 8, v: 4, tiny: true });
    }
  }
  if (extras.has('scarf')) {
    b.geometry(new THREE.TorusGeometry(neck * 1.55, 0.024, 8, 22), M().makeTranslation(0, Y(1.47), 0.0).multiply(rotX(Math.PI / 2 - 0.15)), top.trim, neckW);
    b.loft([
      { y: Y(1.07), x: -0.07, z: -(cz + bust) - 0.008, rx: 0.032, rz: 0.008 },
      { y: Y(1.25), x: -0.07, z: -(cz + bust) - 0.012, rx: 0.032, rz: 0.008 },
      { y: Y(1.44), x: -0.05, z: -cz * 0.75 - 0.012, rx: 0.03, rz: 0.009 },
    ], { seg: 8, c: top.trim, w: (x, y) => mix2(SPINE, CHEST, sstep(Y(1.1), Y(1.25), y)), bot: 0.004 });
  }
  if (extras.has('rag')) {
    // A red shop rag hanging from the back pocket.
    const rag = (x, y) => ((Math.floor((y + 3) * 40) + Math.floor((x + 3) * 40)) % 2 ? 0xc0392b : 0xa02e22);
    b.loft([
      { y: Y(0.8), x: 0.09, z: hpz * 1.02, rx: 0.04, rz: 0.008, n: 3 },
      { y: Y(0.86), x: 0.088, z: hpz * 1.12, rx: 0.042, rz: 0.009, n: 3 },
      { y: Y(0.95), x: 0.085, z: hpz * 1.12, rx: 0.04, rz: 0.01, n: 3 },
    ], { seg: 10, c: rag, w: [[HIPS, 1]], bot: 0.004 });
  }
  if (extras.has('tags')) {
    b.geometry(new THREE.TorusGeometry(neck * 1.45, 0.0025, 4, 16), M().makeTranslation(0, Y(1.4), -0.03).multiply(rotX(Math.PI / 2 - 0.9)), 0xb8bcc0, [[CHEST, 1]]);
    b.geometry(new THREE.BoxGeometry(0.022, 0.034, 0.004), at(0.0, Y(1.31), -(cz + bust) - 0.008), 0xc8ccd0, [[CHEST, 1]]);
  }
  if (extras.has('pouches')) {
    for (const g of [-1, 1]) {
      b.geometry(new THREE.BoxGeometry(0.05, 0.07, 0.045), at(g * (wx + 0.02), Y(1.0), -0.02), 0x3a3f2c, [[HIPS, 1]]);
    }
  }

  const geo = b.build(true);
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.1);
  return geo;
}

// --------------------------------------------------------- rigid gear and hats

function hatGeometry(name, hero) {
  const hat = HATS.find((h) => h.name === name);
  if (!hat || !hat.color) return null;
  const R = rigOf(hero);
  const rows = headRowsOf(hero);
  const hs = R.hs;
  const H = R.P[HEAD]; // hats are children of the head bone
  const b = new Builder();
  const c = hat.color;
  const local = (p) => [p[0] - H[0], p[1] - H[1], p[2] - H[2]];
  const crown = (line, scale, extra, col, V = 7) => b.sheet((u, v) => {
    const t = u * Math.PI * 2;
    return local(headPoint(R, rows, t, HEAD_TOP - (HEAD_TOP - line(t)) * v, scale, extra));
  }, 20, V, col, null);
  const band = (dy0, dy1, scale, extra, col) => b.sheet((u, v) => local(headPoint(R, rows, u * Math.PI * 2, dy0 + (dy1 - dy0) * v, scale, extra)),
    20, 1, col, null, false);
  const front = (dy, scale, extra) => local(headPoint(R, rows, Math.PI * 1.5, dy, scale, extra));
  switch (name) {
    case 'Cap': {
      crown(lineOf([0.045, 0.02, -0.01]), 1.12, 0.009, c);
      const top = local(headPoint(R, rows, 0, HEAD_TOP, 1.12, 0.009));
      b.ellipsoid(top, [0.012 * hs, 0.008 * hs, 0.012 * hs], shade(c, 0.8), null, { u: 6, v: 3 });
      const f = front(0.04, 1.12, 0.009);
      b.ellipsoid([0, f[1] - 0.004, f[2] - 0.04 * hs], [0.09 * hs, 0.009 * hs, 0.075 * hs], shade(c, 0.85), null, { u: 14, v: 4, rot: rotX(-0.1) });
      break;
    }
    case 'Headband': {
      band(0.04, 0.07, 1.075, 0.004, c);
      band(0.07, 0.04, 1.06, 0.003, shade(c, 0.8)); // inner face, seen from above
      const p = local(headPoint(R, rows, Math.PI / 2, 0.05, 1.08, 0.004));
      b.ellipsoid([0, p[1], p[2] + 0.004], [0.016 * hs, 0.014 * hs, 0.012 * hs], shade(c, 0.85), null, { u: 6, v: 4 });
      for (const g of [-1, 1]) {
        b.ellipsoid([g * 0.02 * hs, p[1] - 0.045 * hs, p[2] + 0.012], [0.012 * hs, 0.045 * hs, 0.006 * hs], c, null, { u: 6, v: 4, rot: rotZ(g * 0.35) });
      }
      break;
    }
    case 'Straw Hat': {
      crown(lineOf([0.035, 0.03, 0.03]), 1.13, 0.012, c);
      band(0.03, 0.058, 1.135, 0.013, 0x8e2f2f);
      const f = local(headPoint(R, rows, 0, 0.03, 1, 0));
      b.ellipsoid([0, f[1], f[2]], [0.25 * hs, 0.012 * hs, 0.25 * hs], shade(c, 0.95), null, { u: 22, v: 4 });
      break;
    }
    case 'Helmet': {
      const line = lineOf([0.05, -0.01, -0.045]);
      crown(line, 1.16, 0.008, c, 8);
      // Rim along the helmet's edge.
      b.sheet((u, v) => {
        const t = u * Math.PI * 2;
        return local(headPoint(R, rows, t, line(t) - 0.012 + 0.024 * v, 1.18, 0.01));
      }, 20, 1, shade(c, 0.75), null, false);
      break;
    }
    default:
  }
  return b.build(false);
}

function vestGeometry(hero) {
  const R = rigOf(hero);
  const { B, s } = R;
  const cy = R.P[CHEST][1];
  const [cx, cz] = B.chest;
  const bust = B.bust || 0;
  const b = new Builder();
  const body = 0x4a5a6a;
  const dark = 0x2f3a44;
  const Y = (v) => v * s - cy;
  for (const [zz, rz] of [[-(cz + bust) - 0.012, 0.022], [cz + 0.012, 0.02]]) {
    b.loft([
      { y: Y(1.09), z: zz, rx: cx * 0.82, rz, n: 4 },
      { y: Y(1.4), z: zz * 0.92, rx: cx * 0.78, rz, n: 4 },
    ], { seg: 16, c: body, bot: 0, top: 0 });
  }
  b.loft([{ y: Y(1.1), rx: cx + 0.02, rzf: cz + bust + 0.02, rzb: cz + 0.02 }, { y: Y(1.2), rx: cx + 0.02, rzf: cz + bust + 0.02, rzb: cz + 0.02 }], { seg: 18, c: dark });
  for (const g of [-1, 1]) {
    b.loft([{ y: Y(1.4), x: g * 0.11, z: -cz * 0.6, rx: 0.028, rz: 0.008 }, { y: Y(1.47), x: g * 0.1, z: 0, rx: 0.03, rz: 0.04 }], { seg: 8, c: dark, top: 0 });
  }
  for (let i = -1; i <= 1; i++) {
    b.geometry(new THREE.BoxGeometry(0.06, 0.07, 0.035), at(i * 0.068, Y(1.16), -(cz + bust) - 0.048), 0x3d4b58, null);
  }
  return b.build(false);
}

function packGeometry(hero) {
  const R = rigOf(hero);
  const { B, s } = R;
  const cy = R.P[CHEST][1];
  const cz = B.chest[1];
  const b = new Builder();
  const Y = (v) => v * s - cy;
  const zc = cz + 0.1;
  b.loft([
    { y: Y(1.06), z: zc, rx: 0.145, rz: 0.075, n: 4.5 },
    { y: Y(1.1), z: zc, rx: 0.155, rz: 0.085, n: 4.5 },
    { y: Y(1.4), z: zc - 0.01, rx: 0.15, rz: 0.08, n: 4.5 },
    { y: Y(1.44), z: zc - 0.012, rx: 0.13, rz: 0.065, n: 4.5 },
  ], { seg: 18, c: 0x6b5a3a, bot: 0, top: 0 });
  b.loft([{ y: Y(1.25), z: zc - 0.002, rx: 0.158, rz: 0.09, n: 4 }, { y: Y(1.44), z: zc - 0.01, rx: 0.152, rz: 0.084, n: 4 }], { seg: 18, c: 0x5a4a2e, top: 0.008 });
  b.geometry(new THREE.BoxGeometry(0.16, 0.1, 0.03), at(0, Y(1.15), zc + 0.088), 0x5a4a2e, null);
  for (const g of [-1, 1]) {
    b.loft([{ y: Y(1.12), x: g * 0.1, z: -(cz + (B.bust || 0)) - 0.006, rx: 0.022, rz: 0.006 }, { y: Y(1.44), x: g * 0.1, z: -cz * 0.5, rx: 0.024, rz: 0.007 }], { seg: 6, c: 0x3e3324 });
  }
  return b.build(false);
}

// --------------------------------------------------------------- parachute

const CHUTE_COLORS = [0xff9b21, 0xf3f1ea, 0x2bc4b4, 0xf3f1ea];
function parachuteGeometry() {
  const b = new GeoBuilder();
  const segs = 10;
  const Rr = 2.6;
  const rings = [[Rr, 0], [Rr * 0.82, 0.95], [Rr * 0.45, 1.5], [0.05, 1.7]];
  for (let k = 0; k < segs; k++) {
    const a0 = (k / segs) * Math.PI * 2;
    const a1 = ((k + 1) / segs) * Math.PI * 2;
    const c = CHUTE_COLORS[k % CHUTE_COLORS.length];
    for (let r = 0; r < rings.length - 1; r++) {
      const [ra, ya] = rings[r];
      const [rb, yb] = rings[r + 1];
      b.quad(
        [Math.cos(a0) * ra, ya, Math.sin(a0) * ra], [Math.cos(a0) * rb, yb, Math.sin(a0) * rb],
        [Math.cos(a1) * rb, yb, Math.sin(a1) * rb], [Math.cos(a1) * ra, ya, Math.sin(a1) * ra], c, 0.9 + r * 0.06,
      );
    }
    const lx = Math.cos(a0) * Rr;
    const lz = Math.sin(a0) * Rr;
    b.quad([lx, 0, lz], [lx * 1.01, 0, lz * 1.01 + 0.03], [0.02, -3.2, 0.03], [0, -3.2, 0], 0x2b2b2b);
  }
  return b.build();
}
let chuteGeo = null;
const chuteMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });

// ------------------------------------------------------------- caches, quality

// Detail levels: high (close), low (phones on low quality), far (heroes in
// the distance, about a fifth of the triangles).
const DETAIL_Q = { high: 1, low: 0.72, far: 0.42 };
let nearDetail = 'high';
const standardMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, metalness: 0 });
let heroMat = standardMat();
let farRange = 28;
// Low quality: fewer polygons, a cheaper material, and the far geometry
// from a shorter distance.
export function setHeroQuality(q) {
  const d = q === 'low' ? 'low' : 'high';
  farRange = d === 'low' ? 18 : 28;
  if (d === nearDetail) return;
  nearDetail = d;
  heroMat = d === 'low' ? new THREE.MeshLambertMaterial({ vertexColors: true }) : standardMat();
}
// Beyond this many metres a hero is drawn with the far geometry.
export const heroFarRange = () => farRange;

const bodyCache = new Map();
const rigidCache = new Map();
function bodyGeometry(heroIndex, outfitIndex, hatName, detail) {
  const key = `${heroIndex}|${outfitIndex}|${hatName || ''}|${detail}`;
  let g = bodyCache.get(key);
  if (!g) {
    g = buildBody(lookOf(heroIndex, outfitIndex), hatName, detail);
    bodyCache.set(key, g);
  }
  return g;
}
function rigid(key, make) {
  if (!rigidCache.has(key)) rigidCache.set(key, make());
  return rigidCache.get(key);
}

// ---------------------------------------------------------------- weapons held

// How each weapon is carried. Long guns: the stock's rear end (model z =
// rear) sits in the right shoulder pocket (pocket, chest space; its depth is
// set from the hero's chest) and the weapon turns about it. The pistol is held
// out in front (pivot and at). grip / fore: where the right and left hands
// hold it, in model space. twist: how far the shoulders turn (a bladed stance).
export const HOLD = {
  pistol: { pivot: [0.05, 0.06, -0.12], at: [0, 0, -0.3], grip: [0, -0.06, 0.0], fore: [-0.018, -0.08, 0.012], twist: 0.12, scale: 1 },
  smg: { pocket: [0.13, 0.1], rear: 0.26, grip: [0, -0.075, 0.025], fore: [0, -0.12, -0.13], twist: 0.55, scale: 0.9 },
  ar: { pocket: [0.13, 0.1], rear: 0.42, grip: [0, -0.085, 0.045], fore: [0, -0.05, -0.24], twist: 0.7, scale: 0.8 },
  shotgun: { pocket: [0.13, 0.1], rear: 0.45, grip: [0, -0.05, 0.16], fore: [0, -0.045, -0.36], twist: 0.75, scale: 0.76 },
  sniper: { pocket: [0.13, 0.1], rear: 0.5, grip: [0, -0.06, 0.1], fore: [0, -0.035, -0.3], twist: 0.75, scale: 0.76 },
};

// -------------------------------------------------------------------- the hero

const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _v = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _d = new THREE.Vector3();
const _m = new THREE.Matrix4();
const Y_AXIS = new THREE.Vector3(0, 1, 0);

// Two-bone IK: turns upper and fore so the wrist (the hand bone) reaches T,
// with the elbow bending towards pole. T and pole are in the upper bone's
// parent space.
function reach(upper, fore, hand, T, pole) {
  const S = upper.position;
  const l1 = fore.position.length();
  const l2 = hand.position.length();
  _a.subVectors(T, S);
  let d = _a.length();
  if (d < 1e-6) return;
  _a.multiplyScalar(1 / d);
  d = Math.min(Math.max(d, Math.abs(l1 - l2) + 0.01), (l1 + l2) * 0.999);
  const along = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  _b.copy(pole).addScaledVector(_a, -pole.dot(_a));
  if (_b.lengthSq() < 1e-8) _b.set(0, -1, 0).addScaledVector(_a, _a.y);
  _b.normalize();
  _c.copy(S).addScaledVector(_a, along).addScaledVector(_b, h); // elbow
  _d.subVectors(_c, S).normalize();
  _v.copy(fore.position).normalize();
  upper.quaternion.setFromUnitVectors(_v, _d);
  // Forearm: from the elbow to the target, in the upper arm's frame.
  _d.copy(S).addScaledVector(_a, d).sub(_c).normalize();
  _q.copy(upper.quaternion).invert();
  _d.applyQuaternion(_q);
  _v.copy(hand.position).normalize();
  fore.quaternion.setFromUnitVectors(_v, _d);
}

const angleDiff = (a, b) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

// skin: [outfit, hat] or [outfit, hat, hero] chosen by the player; when it is
// missing (bots) the hero and outfit come from the id, the same on every client.
export function createCharacter(id, skin) {
  const pick = Array.isArray(skin) ? skin : botSkin(id);
  const heroIndex = pick.length > 2 && HEROES[pick[2]] ? pick[2] : botSkin(id)[2];
  const outfitIndex = OUTFITS[pick[0]] ? pick[0] : 0;
  const hatIndex = HATS[pick[1]] ? pick[1] : 0;
  const hero = HEROES[heroIndex];
  const hatName = HATS[hatIndex].color ? HATS[hatIndex].name : '';
  const R = rigOf(hero);

  const root = new THREE.Group();
  const body = new THREE.Group(); // carries the skeleton; tilts for swimming, crawling and falling
  root.add(body);

  // Skeleton in the bind pose.
  const bones = BONE_NAMES.map((name) => {
    const bone = new THREE.Bone();
    bone.name = name;
    return bone;
  });
  bones.forEach((bone, i) => {
    const p = R.P[i];
    const q = PARENT[i] >= 0 ? R.P[PARENT[i]] : [0, 0, 0];
    bone.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
    if (PARENT[i] >= 0) bones[PARENT[i]].add(bone);
  });
  body.add(bones[HIPS]);
  const bind = bones.map((bone) => bone.position.clone());
  const inverses = bones.map((_, i) => new THREE.Matrix4().makeTranslation(-R.P[i][0], -R.P[i][1], -R.P[i][2]));
  const skeleton = new THREE.Skeleton(bones, inverses);

  let detailNow = nearDetail;
  const mesh = new THREE.SkinnedMesh(bodyGeometry(heroIndex, outfitIndex, hatName, detailNow), heroMat);
  mesh.bind(skeleton, new THREE.Matrix4());
  mesh.castShadow = true;
  mesh.boundingSphere = mesh.geometry.boundingSphere;
  root.add(mesh);

  // Rigid pieces.
  const hatGeo = hatName && !(hatName === 'Headband' && hero.top.hood) ? rigid(`hat|${hatName}|${heroIndex}`, () => hatGeometry(hatName, hero)) : null;
  if (hatGeo) {
    const hat = new THREE.Mesh(hatGeo, heroMat);
    hat.castShadow = true;
    bones[HEAD].add(hat);
  }
  const vest = new THREE.Mesh(rigid(`vest|${heroIndex}`, () => vestGeometry(hero)), heroMat);
  vest.visible = false;
  vest.castShadow = true;
  bones[CHEST].add(vest);
  const pack = new THREE.Mesh(rigid(`pack|${heroIndex}`, () => packGeometry(hero)), heroMat);
  pack.visible = false;
  pack.castShadow = true;
  bones[CHEST].add(pack);

  const gunPivot = new THREE.Group();
  const gun = new THREE.Mesh(weaponGeometryOf('ar'), vertexMat);
  gun.castShadow = true;
  gun.visible = false;
  gunPivot.add(gun);
  bones[CHEST].add(gunPivot);

  if (!chuteGeo) chuteGeo = parachuteGeometry();
  const chute = new THREE.Mesh(chuteGeo, chuteMat);
  chute.position.set(0, 5.1, 0);
  chute.visible = false;
  root.add(chute);

  const B_ = bones;
  const [hips, spine, chest, neckB, head] = [B_[HIPS], B_[SPINE], B_[CHEST], B_[NECK], B_[HEAD]];
  const side = [
    { u: B_[UARM_L], f: B_[FARM_L], h: B_[HAND_L], t: B_[THIGH_L], k: B_[SHIN_L], ft: B_[FOOT_L], g: -1 },
    { u: B_[UARM_R], f: B_[FARM_R], h: B_[HAND_R], t: B_[THIGH_R], k: B_[SHIN_R], ft: B_[FOOT_R], g: 1 },
  ];
  const eyes = B_[EYES];
  const tail = B_[TAIL];
  const hipsY = bind[HIPS].y;
  const target = new THREE.Vector3();
  const target2 = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const tmpM = new THREE.Matrix4();
  const qChest = new THREE.Quaternion();
  const qWant = new THREE.Quaternion();
  const pivotAt = new THREE.Vector3();
  // Shoulder to the middle of the fist, nearly straight.
  const armReach = (bind[FARM_L].length() + bind[HAND_L].length()) * 0.985 + 0.055;

  const c = {
    root,
    gun,
    gunPivot,
    mesh,
    skeleton,
    hero,
    heroIndex,
    weapon: -2,
    phase: (id * 1.7) % (Math.PI * 2),
    crouchK: 0,
    punch: 0,
    dead: 0,
    kick: 0,
    t: id * 0.37,
    blink: 2 + (id % 5) * 0.6,
    reloadT: 0,
    tailX: 0,
    tailZ: 0,
    lastYaw: 0,
    airK: 0,
    setWeapon(index) {
      if (index === c.weapon) return;
      c.weapon = index;
      const kind = WEAPON_KINDS[index];
      gun.visible = !!kind;
      if (!kind) return;
      gun.geometry = weaponGeometryOf(kind);
      const hold = HOLD[kind];
      if (hold.pocket) {
        pivotAt.set(hold.pocket[0] * R.s, hold.pocket[1] * R.s, -(hero.build.chest[1] + (hero.build.bust || 0) * 0.5) * 0.9);
        gun.position.set(0, 0, -hold.rear * hold.scale);
      } else {
        pivotAt.set(hold.pivot[0] * R.s, hold.pivot[1] * R.s, hold.pivot[2] * R.s);
        gun.position.set(hold.at[0], hold.at[1], hold.at[2]);
      }
      gunPivot.position.copy(pivotAt);
      gun.scale.setScalar(hold.scale);
    },
    // far: draw the cheap geometry (for heroes far from the camera).
    setFar(far) {
      const d = far ? 'far' : nearDetail;
      if (d === detailNow) return;
      detailNow = d;
      mesh.geometry = bodyGeometry(heroIndex, outfitIndex, hatName, d);
    },
    setGear(armor, packLvl) {
      vest.visible = armor > 0;
      pack.visible = packLvl > 0;
      pack.scale.setScalar(packLvl > 1 ? 1.18 : 1);
    },
    // World position of the muzzle (for tracers and flashes). Also kicks the
    // weapon back: muzzle() is called once per shot.
    muzzle(out) {
      const kind = WEAPON_KINDS[c.weapon];
      c.kick = 1;
      gun.updateWorldMatrix(true, false);
      return gun.localToWorld(out.set(0, 0.03, -(MUZZLE_LENGTH[kind] ?? 0.1)));
    },
    update(dt, st) {
      c.t += dt;
      for (let i = 0; i < bones.length; i++) {
        bones[i].position.copy(bind[i]);
        bones[i].quaternion.identity();
        bones[i].scale.set(1, 1, 1);
      }
      body.position.set(0, 0, 0);
      body.rotation.set(0, 0, 0);

      // Blink every few seconds.
      c.blink -= dt;
      if (c.blink < 0) {
        eyes.scale.y = 0.12;
        if (c.blink < -0.11) c.blink = 2.2 + ((c.t * 7.13) % 3.2);
      }

      if (c.dead > 0) {
        deathPose(dt);
        return;
      }
      chute.visible = !!st.chute;
      if (st.chute) chute.rotation.z = Math.sin(c.t * 0.9) * 0.05;
      gunPivot.visible = !st.seated || !!st.armed;
      const speed = st.speed || 0;
      const moving = Math.min(1, speed / 5.2);
      const run = sstep(3.6, 7.2, speed);
      const freq = speed > 0.25 ? 1.15 + speed * 0.19 : 0;
      c.phase += dt * Math.PI * 2 * freq * (st.ground ? 1 : 0.35);
      c.crouchK += ((st.crouch ? 1 : 0) - c.crouchK) * Math.min(1, dt * 12);
      c.airK += ((!st.ground && !st.chute && !st.swim && !st.seated && !st.down ? 1 : 0) - c.airK) * Math.min(1, dt * 10);
      c.kick = Math.max(0, c.kick - dt * 9);
      const ck = c.crouchK;
      const p = c.phase;
      const pitch = st.pitch || 0;

      // Hair swings with turns and speed.
      const yaw = root.rotation.y;
      const dyaw = dt > 0 ? angleDiff(yaw, c.lastYaw) / dt : 0;
      c.lastYaw = yaw;
      const wantZ = Math.max(-0.5, Math.min(0.5, -dyaw * 0.06));
      const wantX = -(0.05 + 0.45 * run * moving + 0.06 * Math.sin(p * 2) * moving);
      c.tailZ += (wantZ - c.tailZ) * Math.min(1, dt * 5);
      c.tailX += (wantX - c.tailX) * Math.min(1, dt * 6);
      tail.rotation.set(c.tailX, 0, c.tailZ);

      if (st.seated) {
        seatedPose(st, pitch);
        return;
      }
      if (st.down) {
        downPose(moving);
        return;
      }
      if (st.chute) {
        chutePose();
        return;
      }
      if (st.swim) {
        swimPose();
        return;
      }

      // --- legs ---------------------------------------------------------
      const amp = (0.32 + 0.4 * run) * moving * (1 - ck * 0.45);
      for (let i = 0; i < 2; i++) {
        const L = side[i];
        const ph = p + (i ? Math.PI : 0);
        const swing = Math.sin(ph) * amp;
        const lift = Math.max(0, Math.cos(ph));
        const knee = (0.12 + (0.5 + 0.8 * run) * lift) * moving * (1 - ck * 0.3);
        let tx = swing + (1.1 + (i ? -0.15 : 0.25)) * ck;
        let kx = -knee - (1.95 + (i ? 0.25 : -0.1)) * ck;
        // In the air: one knee up, the other trailing.
        tx = tx * (1 - c.airK) + (i ? -0.15 : 0.6) * c.airK;
        kx = kx * (1 - c.airK) + (i ? -0.45 : -0.95) * c.airK;
        L.t.rotation.x = tx;
        L.k.rotation.x = kx;
        L.ft.rotation.x = -(tx + kx) * (0.55 + 0.35 * ck) + 0.12 * lift * moving;
        L.t.rotation.z = L.g * 0.03;
      }
      const bob = (0.012 + 0.03 * run) * moving * Math.abs(Math.sin(p));
      hips.position.y = hipsY - bob - 0.39 * R.s * ck;
      hips.position.z = 0.06 * ck;
      hips.rotation.y = -0.1 * Math.sin(p) * moving * (1 - ck);
      spine.rotation.x = -(0.04 + 0.12 * run) * moving - 0.28 * ck;

      const armed = !!st.armed;
      if (armed) armedPose(dt, st, pitch, moving, run, ck, p);
      else unarmedPose(dt, moving, run, p, ck, pitch);
    },
    // Geometry is shared between characters and stays cached; only the
    // skeleton's bone texture belongs to this one.
    dispose() {
      if (root.parent) root.parent.remove(root);
      skeleton.dispose();
    },
  };

  function unarmedPose(dt, moving, run, p, ck, pitch) {
    chest.rotation.y = 0.16 * Math.sin(p) * moving;
    chest.rotation.x = Math.sin(c.t * 1.7) * 0.015 + pitch * 0.15;
    head.rotation.x = pitch * 0.35 + 0.18 * ck;
    head.rotation.y = -0.1 * Math.sin(p) * moving;
    c.punch = Math.max(0, c.punch - dt * 4);
    const punch = Math.sin(c.punch * Math.PI);
    for (let i = 0; i < 2; i++) {
      const L = side[i];
      const ph = p + (i ? 0 : Math.PI);
      let ax = Math.sin(ph) * (0.3 + 0.6 * run) * moving + 0.15 * ck;
      let fx = 0.2 + 1.05 * run * moving + 0.3 * ck + 0.05 * Math.sin(c.t * 1.7);
      if (i === 1 && punch > 0) {
        ax = ax * (1 - punch) + 1.5 * punch;
        fx = fx * (1 - punch) + 0.1 * punch;
      }
      L.u.rotation.set(ax, 0, L.g * (0.05 + 0.05 * run) + L.g * 0.03 * c.airK * 4);
      L.f.rotation.x = fx;
      L.h.rotation.z = -L.g * 0.12;
    }
  }

  function armedPose(dt, st, pitch, moving, run, ck, p) {
    const kind = WEAPON_KINDS[c.weapon];
    const hold = HOLD[kind] || HOLD.ar;
    // Bladed stance for long guns: the left shoulder comes forward.
    const twist = hold.twist * (1 - 0.25 * run * moving);
    // Aiming down bends the whole back; aiming up mostly the chest.
    const lean = pitch < 0 ? 0.36 : 0.22;
    chest.rotation.set(pitch * lean + 0.04 * Math.sin(c.t * 1.7) * (1 - moving), -twist * 0.65, 0, 'YXZ');
    spine.rotation.x += pitch * (pitch < 0 ? 0.24 : 0.15);
    spine.rotation.y = -twist * 0.35;
    head.rotation.set(pitch * 0.4 + 0.15 * ck, twist * 0.85, 0.08 * twist, 'YXZ');
    // Reloading: the weapon dips and the left hand goes to the magazine.
    if (st.reloading) c.reloadT += dt;
    else c.reloadT = 0;
    const rl = st.reloading ? Math.min(1, c.reloadT * 5) : 0;
    // Weapon orientation in character space: straight along the aim. (A run
    // with no target carries it lower.)
    const carry = run * moving * 0.32;
    _e.set(pitch - 0.55 * rl - carry + c.kick * 0.06, 0, 0.5 * rl + carry * 0.3, 'YXZ');
    qWant.setFromEuler(_e);
    // Chest orientation in character space.
    qChest.copy(body.quaternion).multiply(hips.quaternion).multiply(spine.quaternion).multiply(chest.quaternion);
    gunPivot.quaternion.copy(qChest).invert().multiply(qWant);
    gunPivot.position.set(pivotAt.x, pivotAt.y - 0.06 * rl - carry * 0.08, pivotAt.z + c.kick * 0.035);
    gun.updateMatrix();
    const handPoints = () => {
      gunPivot.updateMatrix();
      tmpM.multiplyMatrices(gunPivot.matrix, gun.matrix);
      // Right hand on the grip, left hand on the fore end (or the magazine).
      target.set(hold.grip[0], hold.grip[1], hold.grip[2]).applyMatrix4(tmpM);
      target2.set(hold.fore[0], hold.fore[1] - 0.05 * rl * Math.abs(Math.sin(c.reloadT * 6)), hold.fore[2] + 0.12 * rl).applyMatrix4(tmpM);
    };
    handPoints();
    // If the left hand cannot reach, slide the weapon back towards it.
    const S = side[0].u.position;
    const far = target2.distanceTo(S) - armReach;
    if (far > 0) {
      _v.subVectors(S, target2).normalize().multiplyScalar(far);
      gunPivot.position.add(_v);
      handPoints();
    }
    for (let i = 0; i < 2; i++) {
      const L = side[i];
      const T = i ? target : target2;
      // Pull the wrist back from the grip by the palm's length.
      _v.subVectors(L.u.position, T).normalize().multiplyScalar(0.06);
      T.add(_v);
      pole.set(L.g * 0.9, -1, i ? 0.25 : -0.2);
      reach(L.u, L.f, L.h, T, pole);
      L.h.rotation.set(0, 0, 0);
      L.h.quaternion.setFromEuler(_e.set(0.2, 0, -L.g * 0.25));
    }
  }

  function seatedPose(st, pitch) {
    body.position.y = -0.42;
    for (const L of side) {
      L.t.rotation.set(1.45, 0, L.g * 0.08);
      L.k.rotation.x = -1.4;
      L.ft.rotation.x = 0.05;
    }
    head.rotation.x = pitch * 0.4;
    const armed = !!st.armed;
    if (armed) {
      armedPose(0, st, pitch, 0, 0, 0, 0);
      return;
    }
    // Hands on the wheel (or the grab rail).
    chest.rotation.x = -0.06;
    for (let i = 0; i < 2; i++) {
      const L = side[i];
      target.set(L.g * 0.17 * R.s, -0.05, -0.36);
      pole.set(L.g, -1, 0.3);
      reach(L.u, L.f, L.h, target, pole);
    }
  }

  // Knocked down: prone, propped on the elbows, crawling.
  function downPose(moving) {
    const crawl = Math.sin(c.phase * 0.6) * moving;
    body.rotation.x = -1.45;
    // Keep the hips over the player's position, just off the ground.
    body.position.set(0, 0.26 - hipsY * Math.cos(1.45), hipsY * Math.sin(1.45));
    spine.rotation.x = 0.22;
    chest.rotation.x = 0.2;
    chest.rotation.y = 0.12 * crawl;
    head.rotation.x = 0.75;
    for (let i = 0; i < 2; i++) {
      const L = side[i];
      const k = i ? -crawl : crawl;
      L.u.rotation.set(1.3 + 0.35 * k, 0, L.g * 0.32);
      L.f.rotation.x = 1.25 - 0.3 * k;
      L.t.rotation.set(0.1 + 0.35 * Math.max(0, k), 0, L.g * (0.12 + 0.2 * Math.max(0, k)));
      L.k.rotation.x = -0.15 - 0.7 * Math.max(0, k);
      L.ft.rotation.x = 0.6;
    }
    gunPivot.visible = false;
  }

  function chutePose() {
    gunPivot.visible = false;
    body.rotation.x = 0.1;
    for (let i = 0; i < 2; i++) {
      const L = side[i];
      const sw = Math.sin(c.t * 1.3 + i * 2) * 0.08;
      L.t.rotation.x = (i ? 0.1 : 0.3) + sw;
      L.k.rotation.x = -0.35 - sw;
      L.ft.rotation.x = 0.4;
      // Hands up on the risers.
      target.set(L.g * 0.21 * R.s, 0.42 * R.s, -0.02);
      pole.set(L.g, -0.2, 0.4);
      reach(L.u, L.f, L.h, target, pole);
    }
    head.rotation.x = -0.15;
  }

  function swimPose() {
    gunPivot.visible = false;
    const stroke = c.phase * 0.55 + c.t * 0.8;
    body.rotation.x = -1.2;
    body.position.set(0, 1.18, 0.75);
    chest.rotation.x = 0.15;
    head.rotation.x = 0.8;
    for (let i = 0; i < 2; i++) {
      const L = side[i];
      const k = i ? -1 : 1;
      L.u.rotation.set(2.6 + Math.sin(stroke) * 1.3 * k, 0, L.g * 0.3);
      L.f.rotation.x = 0.35;
      L.t.rotation.x = Math.sin(stroke * 2) * 0.35 * k;
      L.k.rotation.x = -0.2;
      L.ft.rotation.x = -0.6;
    }
  }

  function deathPose(dt) {
    c.dead += dt;
    chute.visible = false;
    gunPivot.visible = false;
    const buckle = Math.min(1, c.dead / 0.22);
    const fall = sstep(0.12, 0.62, c.dead);
    for (let i = 0; i < 2; i++) {
      const L = side[i];
      L.t.rotation.x = 0.5 * buckle * (1 - fall) + (i ? 0.25 : 0.05) * fall;
      L.k.rotation.x = -0.9 * buckle * (1 - fall) - (i ? 0.5 : 0.15) * fall;
      L.u.rotation.set(-0.4 * fall + 0.3 * buckle, 0, L.g * (0.3 + 1.0 * fall));
      L.f.rotation.x = 0.4;
    }
    hips.position.y = hipsY - 0.22 * buckle * (1 - fall);
    body.rotation.x = 1.48 * fall;
    body.position.set(0, 0.1 * fall, 0.15 * fall);
    head.rotation.x = -0.3 * fall;
    if (c.dead > 2.2) root.position.y -= dt * 0.6;
  }

  // Start in a neutral standing pose.
  c.update(0, { speed: 0, ground: true, pitch: 0 });
  return c;
}
