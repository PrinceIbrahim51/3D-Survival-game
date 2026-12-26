// Weapon, vehicle and loot models, all built from simple primitives so the
// game ships without any binary art assets. Characters are in heroes.js.

import * as THREE from 'three';
import { GeoBuilder, vehicleGeometry } from './scene.js';
import { WEAPON_KINDS, ITEMS, AMMO } from '/shared/items.js';

const lambert = new Map();
function mat(color) {
  let m = lambert.get(color);
  if (!m) {
    m = new THREE.MeshLambertMaterial({ color });
    lambert.set(color, m);
  }
  return m;
}
export const vertexMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });

// ------------------------------------------------------------------ weapons
// Models point down -Z with the grip near the origin.

function weaponGeometry(kind) {
  const b = new GeoBuilder();
  const metal = 0x2a2c30;
  const box = (x0, y0, z0, x1, y1, z1, c) => b.box(x0, y0, z0, x1, y1, z1, c, { bottom: true });
  switch (kind) {
    case 'pistol':
      box(-0.025, 0.0, -0.2, 0.025, 0.055, 0.02, 0xb9bec4);
      box(-0.022, -0.12, -0.02, 0.022, 0.0, 0.03, 0x3a2f28);
      break;
    case 'smg':
      box(-0.03, -0.02, -0.34, 0.03, 0.06, 0.1, 0x3d5a73);
      box(-0.014, 0.0, -0.5, 0.014, 0.03, -0.34, metal);
      box(-0.02, -0.2, -0.16, 0.02, -0.02, -0.1, metal);
      box(-0.022, -0.13, 0.0, 0.022, -0.02, 0.05, metal);
      box(-0.02, 0.0, 0.1, 0.02, 0.04, 0.26, metal);
      break;
    case 'ar':
      box(-0.03, -0.03, -0.42, 0.03, 0.06, 0.14, 0x4f5a3c);
      box(-0.015, 0.0, -0.78, 0.015, 0.03, -0.42, metal);
      box(-0.022, -0.2, -0.2, 0.022, -0.03, -0.12, metal);
      box(-0.022, -0.14, 0.02, 0.022, -0.03, 0.07, metal);
      box(-0.025, -0.06, 0.14, 0.025, 0.05, 0.42, 0x3c4530);
      box(-0.012, 0.06, -0.3, 0.012, 0.1, -0.05, metal);
      break;
    case 'shotgun':
      box(-0.028, -0.02, -0.2, 0.028, 0.055, 0.12, metal);
      box(-0.02, 0.0, -0.82, 0.02, 0.045, -0.2, 0x35373b);
      box(-0.03, -0.035, -0.55, 0.03, 0.0, -0.3, 0x7a5332);
      box(-0.026, -0.08, 0.12, 0.026, 0.04, 0.45, 0x7a5332);
      break;
    case 'sniper':
      box(-0.03, -0.03, -0.36, 0.03, 0.055, 0.14, 0xa8946a);
      box(-0.013, 0.0, -1.05, 0.013, 0.028, -0.36, metal);
      box(-0.022, 0.075, -0.3, 0.022, 0.12, 0.06, metal);
      box(-0.01, 0.055, -0.22, 0.01, 0.075, -0.18, metal);
      box(-0.01, 0.055, -0.02, 0.01, 0.075, 0.02, metal);
      box(-0.02, -0.16, -0.14, 0.02, -0.03, -0.08, metal);
      box(-0.026, -0.08, 0.14, 0.026, 0.045, 0.5, 0x8c7a56);
      break;
    default:
  }
  return b.build();
}

const weaponGeo = {};
for (const k of WEAPON_KINDS) weaponGeo[k] = weaponGeometry(k);
export const weaponGeometryOf = (kind) => weaponGeo[kind];
export const MUZZLE_LENGTH = { pistol: 0.2, smg: 0.5, ar: 0.78, shotgun: 0.82, sniper: 1.05 };

// ------------------------------------------------------------------ vehicles

const wreckMat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, color: 0x3a3632 });

// A drivable vehicle. The model faces +X; game yaw 0 faces -Z, hence the offset.
export function createVehicleView(type, variant) {
  const mesh = new THREE.Mesh(vehicleGeometry(type, variant), vertexMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const root = new THREE.Group();
  root.add(mesh);
  mesh.rotation.y = Math.PI / 2;
  return {
    root,
    set(x, y, z, yaw) {
      root.position.set(x, y, z);
      root.rotation.y = yaw;
    },
    setWrecked(on) {
      mesh.material = on ? wreckMat : vertexMat;
    },
    dispose() {
      mesh.geometry.dispose();
      if (root.parent) root.parent.remove(root);
    },
  };
}

// A floating name label, used for team-mates.
export function createNameTag(text, color = '#7dffa0') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  ctx.font = '700 34px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = 'rgba(0,0,0,0.85)';
  ctx.strokeText(text, 128, 32);
  ctx.fillStyle = color;
  ctx.fillText(text, 128, 32);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, fog: false }));
  sprite.scale.set(2.4, 0.6, 1);
  sprite.position.y = 2.25;
  sprite.renderOrder = 10;
  return sprite;
}

// --------------------------------------------------------------------- loot

function lootGeometry(kind) {
  const info = ITEMS[kind];
  const b = new GeoBuilder();
  const box = (x0, y0, z0, x1, y1, z1, c) => b.box(x0, y0, z0, x1, y1, z1, c, { bottom: true });
  switch (info.type) {
    case 'ammo': {
      const c = AMMO[info.ammo].color;
      box(-0.16, 0, -0.11, 0.16, 0.16, 0.11, 0x4b4f3a);
      box(-0.165, 0.05, -0.115, 0.165, 0.11, 0.115, c);
      break;
    }
    case 'heal':
      if (info.heal === 'medkit') {
        box(-0.2, 0, -0.14, 0.2, 0.2, 0.14, 0xd8372e);
        box(-0.05, 0.2, -0.11, 0.05, 0.215, 0.11, 0xffffff);
        box(-0.13, 0.2, -0.035, 0.13, 0.215, 0.035, 0xffffff);
      } else {
        box(-0.1, 0, -0.1, 0.1, 0.13, 0.1, 0xf4f1e8);
        box(-0.105, 0.045, -0.105, 0.105, 0.085, 0.105, 0xd8372e);
      }
      break;
    case 'armor': {
      const c = info.level === 2 ? 0x39526b : 0x6f8496;
      box(-0.2, 0, -0.1, 0.2, 0.36, 0.1, c);
      box(-0.2, 0.36, -0.1, -0.09, 0.47, 0.1, c);
      box(0.09, 0.36, -0.1, 0.2, 0.47, 0.1, c);
      box(-0.12, 0.1, -0.115, 0.12, 0.24, -0.1, 0x2a333c);
      break;
    }
    case 'throw':
      if (info.throw === 'grenade') {
        box(-0.09, 0, -0.09, 0.09, 0.2, 0.09, 0x3f5a2e);
        box(-0.05, 0.2, -0.05, 0.05, 0.26, 0.05, 0x2a2a2a);
        box(0.02, 0.2, -0.02, 0.12, 0.23, 0.02, 0xc9c9c9);
      } else {
        box(-0.08, 0, -0.08, 0.08, 0.26, 0.08, 0x9aa3a8);
        box(-0.085, 0.09, -0.085, 0.085, 0.15, 0.085, 0x3f8efc);
        box(-0.04, 0.26, -0.04, 0.04, 0.31, 0.04, 0x2a2a2a);
      }
      break;
    case 'att':
      if (kind === 'att_mag') {
        box(-0.04, 0, -0.07, 0.04, 0.3, 0.07, 0x2b2d31);
        box(-0.045, 0.24, -0.075, 0.045, 0.3, 0.075, 0xc58cff);
      } else if (kind === 'att_scope') {
        box(-0.05, 0.06, -0.2, 0.05, 0.16, 0.2, 0x2b2d31);
        box(-0.065, 0.045, -0.24, 0.065, 0.175, -0.18, 0xc58cff);
        box(-0.025, 0, -0.06, 0.025, 0.06, 0.06, 0x2b2d31);
      } else {
        box(-0.035, 0, -0.035, 0.035, 0.22, 0.035, 0x2b2d31);
        box(-0.05, 0.22, -0.1, 0.05, 0.27, 0.1, 0xc58cff);
      }
      break;
    case 'pack': {
      const c = info.level === 2 ? 0x4e6b3a : 0x8a6a40;
      const s = info.level === 2 ? 1.2 : 1;
      box(-0.17 * s, 0, -0.1 * s, 0.17 * s, 0.4 * s, 0.1 * s, c);
      box(-0.12 * s, 0.06 * s, -0.15 * s, 0.12 * s, 0.24 * s, -0.1 * s, 0x3a2f22);
      box(-0.17 * s, 0.4 * s, -0.06 * s, 0.17 * s, 0.45 * s, 0.06 * s, 0x3a2f22);
      break;
    }
    default:
  }
  return b.build();
}

const GLOW = { weapon: 0xffb23e, ammo: 0xd8e06a, heal: 0x7dffa0, armor: 0x7ab8ff, pack: 0xd9a066, throw: 0xff7a5c, att: 0xc58cff };

// Draws every loot item on the ground with one instanced mesh per item kind.
export class LootView {
  constructor(scene) {
    this.scene = scene;
    this.items = new Map(); // id -> { kind, x, y, z, slot }
    this.byKind = new Map();
    this.dummy = new THREE.Object3D();
    const ring = new THREE.RingGeometry(0.28, 0.4, 20);
    ring.rotateX(-Math.PI / 2);
    this.rings = new THREE.InstancedMesh(
      ring,
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending }),
      512,
    );
    this.rings.count = 0;
    this.rings.frustumCulled = false;
    this.rings.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(512 * 3), 3);
    scene.add(this.rings);
    this.color = new THREE.Color();
    this.dirty = true;
  }

  group(kind) {
    let g = this.byKind.get(kind);
    if (!g) {
      const isWeapon = ITEMS[kind].type === 'weapon';
      const mesh = new THREE.InstancedMesh(isWeapon ? weaponGeo[kind] : lootGeometry(kind), vertexMat, 96);
      mesh.count = 0;
      mesh.frustumCulled = false;
      mesh.castShadow = true;
      this.scene.add(mesh);
      g = { mesh, list: [], isWeapon };
      this.byKind.set(kind, g);
    }
    return g;
  }

  add(id, kind, x, y, z) {
    if (!ITEMS[kind] || this.items.has(id)) return;
    const it = { id, kind, x, y, z, phase: (id * 0.618) % 1 };
    this.items.set(id, it);
    this.group(kind).list.push(it);
    this.dirty = true;
  }

  remove(id) {
    const it = this.items.get(id);
    if (!it) return;
    this.items.delete(id);
    const list = this.group(it.kind).list;
    list.splice(list.indexOf(it), 1);
    this.dirty = true;
  }

  clear() {
    this.items.clear();
    for (const g of this.byKind.values()) {
      g.list.length = 0;
      g.mesh.count = 0;
    }
    this.rings.count = 0;
    this.dirty = true;
  }

  update(time) {
    const d = this.dummy;
    let r = 0;
    for (const [kind, g] of this.byKind) {
      const n = Math.min(g.list.length, 96);
      g.mesh.count = n;
      const scale = g.isWeapon ? 1.5 : 1.25;
      for (let i = 0; i < n; i++) {
        const it = g.list[i];
        const bob = Math.sin(time * 2 + it.phase * 6.28) * 0.05;
        d.position.set(it.x, it.y + 0.28 + bob, it.z);
        d.rotation.set(0, time * 1.2 + it.phase * 6.28, g.isWeapon ? 0.5 : 0);
        d.scale.setScalar(scale);
        d.updateMatrix();
        g.mesh.setMatrixAt(i, d.matrix);
        if (this.dirty && r < 512) {
          d.position.set(it.x, it.y + 0.04, it.z);
          d.rotation.set(0, 0, 0);
          d.scale.setScalar(g.isWeapon ? 1.3 : 1);
          d.updateMatrix();
          this.rings.setMatrixAt(r, d.matrix);
          this.rings.setColorAt(r, this.color.setHex(GLOW[ITEMS[kind].type]));
          r++;
        }
      }
      g.mesh.instanceMatrix.needsUpdate = true;
    }
    if (this.dirty) {
      this.rings.count = r;
      this.rings.instanceMatrix.needsUpdate = true;
      this.rings.instanceColor.needsUpdate = true;
      this.dirty = false;
    }
  }
}
