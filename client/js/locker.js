// The hero locker: pick a hero, outfit and hat, with a live 3D preview.
//
// The preview has its own small renderer, made when the locker opens and
// thrown away when it closes, so the menu costs nothing while it is shut.
// Face portraits for the hero cards are drawn once with the game's renderer.

import * as THREE from 'three';
import { createCharacter } from './heroes.js';
import { HEROES, OUTFITS, HATS, SIGNATURE, levelOf } from '/shared/cosmetics.js';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');

function studioLights(scene) {
  scene.add(new THREE.HemisphereLight(0xe8f4ff, 0x6a7a55, 1.5));
  const key = new THREE.DirectionalLight(0xfff1d6, 2.4);
  key.position.set(2.5, 4, 5);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x9fd8ff, 1.4);
  rim.position.set(-3, 3, -4);
  scene.add(rim);
}

// Soft round shadow under the hero.
function blobShadow() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.002;
  return m;
}

// Head-and-shoulders pictures of every hero, as data URLs, drawn with the
// given renderer into an offscreen target.
let portraitCache = null;
export function heroPortraits(renderer) {
  if (portraitCache) return portraitCache;
  const size = 128;
  const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  studioLights(scene);
  const cam = new THREE.PerspectiveCamera(24, 1, 0.05, 20);
  const pixels = new Uint8Array(size * size * 4);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d');
  const img = g.createImageData(size, size);
  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();
  const prevShadow = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  renderer.setClearColor(0x000000, 0);
  portraitCache = HEROES.map((hero, i) => {
    const c = createCharacter(i + 1, [SIGNATURE, 0, i]);
    c.update(0, { speed: 0, ground: true, pitch: 0 });
    scene.add(c.root);
    c.root.rotation.y = Math.PI - 0.35;
    c.root.updateMatrixWorld(true);
    const head = new THREE.Vector3().setFromMatrixPosition(c.skeleton.bones[4].matrixWorld);
    cam.position.set(head.x + 0.32, head.y + 0.05, head.z + 1.15);
    cam.lookAt(head.x, head.y - 0.0, head.z);
    renderer.setRenderTarget(rt);
    renderer.clear();
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, size, size, pixels);
    scene.remove(c.root);
    c.dispose();
    // The target is upside down compared to a canvas.
    for (let y = 0; y < size; y++) img.data.set(pixels.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
    g.putImageData(img, 0, 0);
    return canvas.toDataURL('image/png');
  });
  renderer.setRenderTarget(prevTarget);
  renderer.setClearColor(prevClear, prevAlpha);
  renderer.shadowMap.enabled = prevShadow;
  rt.dispose();
  return portraitCache;
}

export class Locker {
  // el: the overlay; profile: saved choices; save(): persists them;
  // portraits(): returns the portrait list.
  constructor({ el, profile, save, portraits, onChange }) {
    this.el = el;
    this.profile = profile;
    this.save = save;
    this.portraits = portraits;
    this.onChange = onChange || (() => {});
    this.$ = (id) => el.querySelector('#' + id);
    this.viewing = profile.hero;
    this.renderer = null;
    this.raf = 0;
    this.spin = 0;
    this.drag = null;
    this.$('locker-done').addEventListener('click', () => this.close());
  }

  get isOpen() {
    return !this.el.classList.contains('hidden');
  }

  open() {
    this.viewing = this.profile.hero;
    this.el.classList.remove('hidden');
    this.render();
    this.startPreview();
  }

  close() {
    this.el.classList.add('hidden');
    this.stopPreview();
  }

  // Lists of heroes, outfits and hats.
  render() {
    const p = this.profile;
    const lv = levelOf(p.xp).level;
    const portraits = this.portraits() || [];
    const list = this.$('locker-heroes');
    list.textContent = '';
    HEROES.forEach((h, i) => {
      const btn = document.createElement('button');
      const locked = h.level > lv;
      const img = document.createElement('img');
      img.alt = '';
      if (portraits[i]) img.src = portraits[i];
      const sub = document.createElement('small');
      sub.textContent = locked ? `Level ${h.level}` : h.role;
      btn.append(img, h.name, sub);
      btn.dataset.hero = i;
      btn.classList.toggle('on', p.hero === i);
      btn.classList.toggle('viewing', this.viewing === i && p.hero !== i);
      btn.classList.toggle('locked', locked);
      btn.addEventListener('click', () => {
        this.viewing = i;
        if (!locked) {
          p.hero = i;
          this.save();
          this.onChange();
        }
        this.render();
        this.showHero();
      });
      list.append(btn);
    });
    const fill = (el, items, key, color) => {
      el.textContent = '';
      items.forEach(([item, i]) => {
        const btn = document.createElement('button');
        const locked = item.level > lv;
        const sw = document.createElement('i');
        sw.style.background = color(item);
        btn.append(sw, locked ? `Level ${item.level}` : item.name);
        btn.classList.toggle('on', p[key] === i);
        btn.classList.toggle('locked', locked);
        btn.disabled = locked;
        btn.addEventListener('click', () => {
          p[key] = i;
          this.save();
          this.onChange();
          this.render();
          this.showHero();
        });
        el.append(btn);
      });
    };
    const shown = HEROES[this.viewing];
    // Signature first, then the colour sets.
    const outfits = [[OUTFITS[SIGNATURE], SIGNATURE], ...OUTFITS.slice(0, SIGNATURE).map((o, i) => [o, i])];
    fill(this.$('locker-outfits'), outfits, 'outfit', (o) => (o.shirt == null
      ? `linear-gradient(90deg, ${hex(shown.top.color)} 60%, ${hex(shown.bottom.color)} 60%)`
      : `linear-gradient(90deg, ${hex(o.shirt)} 60%, ${hex(o.pants)} 60%)`));
    fill(this.$('locker-hats'), HATS.map((h, i) => [h, i]), 'hat', (h) => (h.color ? hex(h.color) : 'transparent'));
    this.$('locker-name').textContent = shown.name;
    this.$('locker-role').textContent = shown.role;
    this.$('locker-bio').textContent = shown.bio;
    const lock = this.$('locker-lock');
    lock.classList.toggle('hidden', shown.level <= lv);
    lock.textContent = `Unlocks at level ${shown.level}`;
  }

  // --------------------------------------------------------------- preview
  startPreview() {
    if (this.renderer) return;
    // A fresh canvas each time: a canvas whose context was released cannot
    // make another.
    const old = this.$('locker-canvas');
    const canvas = document.createElement('canvas');
    canvas.id = 'locker-canvas';
    old.replaceWith(canvas);
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      return; // no second WebGL context: the cards still work
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    studioLights(this.scene);
    this.scene.add(blobShadow());
    this.camera = new THREE.PerspectiveCamera(26, 1, 0.05, 30);
    this.showHero();
    canvas.onpointerdown = (e) => {
      this.drag = { x: e.clientX, spin: this.spin };
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (this.drag) this.spin = this.drag.spin + (e.clientX - this.drag.x) * 0.012;
    };
    canvas.onpointerup = canvas.onpointercancel = () => {
      this.drag = null;
    };
    let last = performance.now();
    const loop = (now) => {
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      this.frame(dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  showHero() {
    if (!this.renderer) return;
    if (this.hero) {
      this.scene.remove(this.hero.root);
      this.hero.dispose();
    }
    const p = this.profile;
    const outfit = this.viewing === p.hero ? p.outfit : SIGNATURE;
    this.hero = createCharacter(1, [outfit, this.viewing === p.hero ? p.hat : 0, this.viewing]);
    this.hero.setWeapon(2);
    this.scene.add(this.hero.root);
  }

  frame(dt) {
    const canvas = this.renderer.domElement;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * this.renderer.getPixelRatio()) || canvas.height !== Math.round(h * this.renderer.getPixelRatio())) {
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    }
    if (!this.drag) this.spin += dt * 0.35;
    const c = this.hero;
    // Three-quarter view, swaying, weapon lowered.
    c.root.rotation.y = Math.PI + 0.62 + 0.4 * Math.sin(this.spin);
    c.update(dt, { speed: 0, ground: true, pitch: -0.6, armed: true });
    // Fit about 2.5 m of height (the hero plus room for the name and the
    // text), or 1.3 m of width on narrow screens.
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const dist = Math.max(2.5 / (2 * tan), 1.3 / (2 * tan * this.camera.aspect));
    this.camera.position.set(0, 1.15, dist);
    this.camera.lookAt(0, 0.98, 0);
    this.renderer.render(this.scene, this.camera);
  }

  stopPreview() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (!this.renderer) return;
    if (this.hero) this.hero.dispose();
    this.hero = null;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer = null;
  }
}
