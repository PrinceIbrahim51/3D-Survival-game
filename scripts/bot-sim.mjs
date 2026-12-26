// Bug hunt by simulation: plays whole bot-only matches on the real server code
// as fast as the CPU allows and reports anything that goes wrong.
//
//   npm run test:bots                             # the standard set, 380 matches (below)
//   node scripts/bot-sim.mjs --matches=50 --team=2 --players=16 --seed=400
//
// Flags: an exception in the match code; a position, speed or health that is
// not a number; a player below the ground; a match that does not end within
// 10 minutes; and a stuck bot: one that wanted to go somewhere but stayed
// within 2.5 m of the same spot for 30 s while on its feet and not healing or
// reviving. (A bot waiting where it is, with nowhere to go, is not stuck.)
// Exits with code 1 if anything was flagged.
import { Match } from '../server/match.js';
import { mulberry32 } from '../shared/rng.js';

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, '').split('=')));
const runs = args.matches
  ? [{ matches: +args.matches, team: +(args.team || 1), players: +(args.players || 12), seed: +(args.seed || 1) }]
  : [
    { matches: 200, team: 1, players: 12, seed: 100 },
    { matches: 100, team: 2, players: 16, seed: 400 },
    { matches: 60, team: 4, players: 24, seed: 700 },
    { matches: 20, team: 1, players: 50, seed: 900 },
  ];

const mean = (a) => {
  const v = a.filter((x) => x !== null);
  return v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN;
};

function playMatch(seed, teamSize, fillTo, issues) {
  const m = new Match({ lobbySeconds: 0, teamSize, fillTo, maxPlayers: Math.max(16, fillTo), rnd: mulberry32(seed), endSeconds: 0 });
  const c = { id: 1, name: 'Watcher', send() {}, sendRaw() {} };
  m.addClient(c);
  m.deadline = 0;
  m.update();
  // The one human seat leaves the fight at once: only bots play.
  const human = c.player;
  human.alive = false;
  human.place = m.total;
  m.aliveCount--;
  if (m.teams.get(human.team).every((q) => !q.alive)) m.teamsAlive--;

  const flag = (kind, info) => issues.push({ match: seed, kind, ...info });
  const trail = new Map();
  const flagged = new Set();
  let firstDeath = null;
  let aliveAt60 = null;
  let t = 0;
  for (let tick = 0; tick < 30 * 600 && m.state === 'playing'; tick++) {
    try {
      m.step();
    } catch (e) {
      flag('exception', { t, error: e.stack.split('\n').slice(0, 3).join(' | ') });
      break;
    }
    t = m.time / 1000;
    if (firstDeath === null && m.aliveCount < m.total - 1) firstDeath = t;
    if (tick % 30) continue;
    let alive = 0;
    for (const p of m.players.values()) {
      if (!p.alive) continue;
      alive++;
      const s = p.s;
      if (![s.x, s.y, s.z, s.vx, s.vy, s.vz, p.hp].every(Number.isFinite)) flag('not a number', { t, who: p.name });
      const ground = m.world.heightAt(s.x, s.z);
      if (s.y < ground - 2.5 && s.y < -3) flag('below the ground', { t, who: p.name, y: +s.y.toFixed(1) });
      if (!p.bot || s.chute || flagged.has(p)) continue;
      let tr = trail.get(p);
      if (!tr) trail.set(p, (tr = []));
      tr.push([t, s.x, s.z, !!(p.ai.goal || p.ai.path)]);
      while (tr[0][0] < t - 30) tr.shift();
      if (tr.length < 30 || p.heal || p.downed || p.reviving) continue;
      const wanted = tr.filter((x) => x[3]).length;
      if (wanted >= tr.length / 2 && tr.every(([, x, z]) => Math.hypot(x - tr[0][1], z - tr[0][2]) < 2.5)) {
        flagged.add(p);
        const g = p.ai.goal;
        flag('stuck', { t: Math.round(t), who: p.name, at: [+s.x.toFixed(1), +s.y.toFixed(1), +s.z.toFixed(1)], goal: g && [+g.x.toFixed(1), +g.z.toFixed(1), g.item ? 'item' : g.zone ? 'zone' : 'place'] });
      }
    }
    if (t >= 60 && aliveAt60 === null) aliveAt60 = alive;
  }
  if (m.state === 'playing') flag('no end', { t, alive: m.aliveCount });
  return { length: t, firstDeath, aliveAt60 };
}

const kinds = (issues) => {
  const n = {};
  for (const i of issues) n[i.kind] = (n[i.kind] || 0) + 1;
  return Object.entries(n).map(([k, v]) => `${k}: ${v}`).join(', ');
};

let total = 0;
for (const r of runs) {
  const issues = [];
  const results = [];
  const started = Date.now();
  for (let k = 0; k < r.matches; k++) results.push(playMatch(r.seed + k, r.team, r.players, issues));
  const mode = r.team === 1 ? 'Solo' : r.team === 2 ? 'Duo' : 'Squad';
  const lengths = results.map((x) => x.length);
  console.log(
    `${mode}, ${r.players} players, ${r.matches} matches (seeds ${r.seed}-${r.seed + r.matches - 1}): ` +
    `${issues.length ? issues.length + ' problems (' + kinds(issues) + ')' : 'no problems'}. ` +
    `Match length ${Math.round(mean(lengths))} s (${Math.round(Math.min(...lengths))}-${Math.round(Math.max(...lengths))}), ` +
    `first elimination after ${Math.round(mean(results.map((x) => x.firstDeath)))} s, ` +
    `${Math.round(mean(results.map((x) => x.aliveAt60)))} still standing after 60 s. ` +
    `(${((Date.now() - started) / 1000).toFixed(0)} s)`,
  );
  for (const i of issues.slice(0, 20)) console.log('  ' + JSON.stringify(i));
  total += issues.length;
}
process.exit(total ? 1 : 0);
