import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorld } from '../shared/world.js';
import { getNav } from '../server/nav.js';
import { Match } from '../server/match.js';
import { mulberry32 } from '../shared/rng.js';
import { PLAYER_RADIUS, SWIM_DEPTH } from '../shared/constants.js';

const world = getWorld();
const nav = getNav(world);
const N = nav.size;

// Connected areas of the bots' walking grid.
function components() {
  const comp = new Int32Array(N * N).fill(-1);
  const sizes = [];
  for (let i = 0; i < N * N; i++) {
    if (!nav.walk[i] || comp[i] !== -1) continue;
    const id = sizes.length;
    let n = 0;
    const stack = [i];
    comp[i] = id;
    while (stack.length) {
      const c = stack.pop();
      n++;
      const x = c % N;
      const z = (c - x) / N;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= N || nz >= N) continue;
        const j = nz * N + nx;
        if (nav.walk[j] && comp[j] === -1) {
          comp[j] = id;
          stack.push(j);
        }
      }
    }
    sizes.push(n);
  }
  return { comp, sizes, main: sizes.indexOf(Math.max(...sizes)) };
}

test('bots can walk to every loot spot on the ground, inside every building', () => {
  const { comp, sizes, main } = components();
  const cut = [];
  for (const sp of world.lootSpawns) {
    if (sp.y - nav.floorAt(sp.x, sp.z) > 0.9) continue; // roofs and towers are for humans
    const c = nav.nearestWalkable(sp.x, sp.z, 3, sp.y);
    if (c === -1 || comp[c] !== main) cut.push(`${sp.x.toFixed(1)},${sp.z.toFixed(1)} (area of ${c === -1 ? 0 : sizes[comp[c]]} m²)`);
  }
  assert.deepEqual(cut, [], 'loot spots cut off from the rest of the island');
});

test('a bot pressed against the inside of a wall starts its route on its own side of the wall', () => {
  let checked = 0;
  for (const f of world.boxes) {
    if (f.k !== 'floor') continue;
    // Building floors overhang the walls by 0.25 m; walls are 0.3 m thick.
    const y = f.y1;
    const inner = [
      [f.x0 + 0.55 + PLAYER_RADIUS, (z) => z],
      [f.x1 - 0.55 - PLAYER_RADIUS, (z) => z],
    ];
    for (const [x] of inner) {
      for (let z = f.z0 + 1.5; z < f.z1 - 1.5; z += 0.7) {
        const path = nav.findPath(x, z, 0, 0, 9000, y);
        if (!path) continue;
        checked++;
        const [wx, wz] = path[0];
        assert.ok(!nav.segmentBlocked(x, z, wx, wz, y, 0), `from (${x.toFixed(1)}, ${z.toFixed(1)}) the first step (${wx}, ${wz}) is through a wall`);
      }
    }
  }
  assert.ok(checked > 100, `checked ${checked} spots`);
});

test('a bot on a flat roof finds a way down to open ground', () => {
  let checked = 0;
  for (const r of world.boxes) {
    if (r.k !== 'roof') continue;
    const x = (r.x0 + r.x1) / 2;
    const z = (r.z0 + r.z1) / 2;
    const down = nav.wayDown(x, z, r.y1);
    assert.ok(down, `no way down from the roof at (${x.toFixed(1)}, ${z.toFixed(1)})`);
    const [dx, dz] = down;
    assert.ok(nav.isWalkable(dx, dz) && nav.openAbove(dx, dz, r.y1), 'it leads to walkable open ground');
    assert.ok(dx < r.x0 || dx > r.x1 || dz < r.z0 || dz > r.z1, 'off the roof');
    checked++;
  }
  assert.ok(checked > 20);
});

// Plays bot-only matches at full speed and reports bots that stood within a
// few metres of the same spot for 30 s while on their feet and not healing.
function stuckBots(seed, teamSize, fillTo) {
  const m = new Match({ lobbySeconds: 0, teamSize, fillTo, rnd: mulberry32(seed), endSeconds: 0 });
  const c = { id: 1, name: 'Watcher', send() {}, sendRaw() {} };
  m.addClient(c);
  m.deadline = 0;
  m.update();
  // The one human leaves the fight at once; the bots play it out.
  const human = c.player;
  human.alive = false;
  human.place = m.total;
  m.aliveCount--;
  if (m.teams.get(human.team).every((q) => !q.alive)) m.teamsAlive--;
  const trail = new Map();
  const stuck = [];
  const seen = new Set();
  for (let tick = 0; tick < 30 * 400 && m.state === 'playing'; tick++) {
    m.step();
    if (tick % 30) continue;
    const t = m.time / 1000;
    for (const p of m.players.values()) {
      if (!p.alive || !p.bot || p.s.chute) continue;
      let tr = trail.get(p);
      if (!tr) trail.set(p, (tr = []));
      tr.push([t, p.s.x, p.s.z]);
      while (tr[0][0] < t - 30) tr.shift();
      if (tr.length < 30 || p.heal || p.downed || p.reviving || seen.has(p)) continue;
      if (tr.every(([, x, z]) => Math.hypot(x - tr[0][1], z - tr[0][2]) < 2.5)) {
        seen.add(p);
        stuck.push(`${p.name} at (${p.s.x.toFixed(1)}, ${p.s.z.toFixed(1)}) after ${t.toFixed(0)} s (match ${seed})`);
      }
    }
  }
  assert.notEqual(m.state, 'playing', 'the match ends');
  return stuck;
}

test('bots do not get stuck: walls, roofs and the edge of the safe zone', () => {
  const stuck = [];
  for (let seed = 1; seed <= 12; seed++) stuck.push(...stuckBots(seed, 1, 12));
  for (let seed = 1; seed <= 4; seed++) stuck.push(...stuckBots(100 + seed, 2, 16));
  assert.deepEqual(stuck, []);
});

test('a bot in the sea beside the pier swims for the shore, not for the deck above it', () => {
  const pier = world.boxes.find((b) => b.k === 'pier');
  const y = -SWIM_DEPTH;
  let checked = 0;
  for (let z = pier.z0 + 4; z < pier.z1 - 2; z += 3) {
    for (const x of [pier.x0 - 0.5, pier.x1 + 0.5]) {
      if (world.heightAt(x, z) > -1.5) continue; // the shore end: not deep enough to swim
      const path = nav.findPath(x, z, 0, 0, 9000, y);
      assert.ok(path, `a way out from (${x}, ${z})`);
      const [wx, wz] = path[0];
      const onDeck = wx > pier.x0 && wx < pier.x1 && wz > pier.z0 && wz < pier.z1;
      assert.ok(!onDeck && !nav.segmentBlocked(x, z, wx, wz, y, 0), `from (${x}, ${z}) it heads for (${wx}, ${wz})`);
      checked++;
    }
  }
  assert.ok(checked > 10);
});

test('bot team-mates land beside their human and come back to revive them', () => {
  for (const seed of [25, 33, 1, 2, 3, 4]) {
    const m = new Match({ lobbySeconds: 0, teamSize: 2, fillTo: 4, zoneScale: 4, rnd: mulberry32(seed), endSeconds: 0 });
    const c = { id: 1, name: 'Human', send() {}, sendRaw() {} };
    m.addClient(c);
    m.deadline = 0;
    m.update();
    const h = c.player;
    const mate = m.teams.get(h.team).find((q) => q !== h);
    for (let i = 0; i < 30 * 60 && (h.s.chute || mate.s.chute); i++) m.step();
    const apart = Math.hypot(h.s.x - mate.s.x, h.s.z - mate.s.z);
    assert.ok(apart < 15, `match ${seed}: landed ${apart.toFixed(1)} m apart`);
    for (const q of m.players.values()) if (q.ai) q.ai.passive = true;
    m.damage(h, 500, null, 'zone', false);
    assert.ok(h.downed);
    for (let i = 0; i < 30 * 40 && h.downed && h.alive; i++) m.step();
    assert.ok(h.alive && !h.downed, `match ${seed}: revived`);
  }
});
