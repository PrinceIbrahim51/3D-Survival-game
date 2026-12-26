// Application shell: renderer, menus, lobby, and the hand-off to a Game for
// the duration of each match.

import * as THREE from 'three';
import { getWorld } from '/shared/world.js';
import { buildWorldScene } from './scene.js';
import { Net } from './net.js';
import { Input, isTouchDevice } from './input.js';
import { Hud } from './hud.js';
import { GameAudio } from './audio.js';
import { Game } from './game.js';
import { causeText } from './hud.js';
import { loadProfile, saveProfile, recordMatch, HEROES, levelOf } from './profile.js';
import { setHeroQuality } from './heroes.js';
import { Locker, heroPortraits } from './locker.js';

const $ = (id) => document.getElementById(id);
const isTouch = isTouchDevice();

// ------------------------------------------------------------------ settings
const defaults = { sens: 1, vol: 0.7, quality: isTouch ? 'low' : 'medium', invert: false, name: '', room: '', team: 1 };
let settings = { ...defaults };
try {
  settings = { ...defaults, ...JSON.parse(localStorage.getItem('pls-settings') || '{}') };
} catch { /* private mode: keep defaults */ }
function saveSettings() {
  try {
    localStorage.setItem('pls-settings', JSON.stringify(settings));
  } catch { /* ignore */ }
}

const profile = loadProfile();
saveProfile(profile);

// ------------------------------------------------------------------ renderer
const canvas = $('view');
const quality = ['low', 'medium', 'high'].includes(settings.quality) ? settings.quality : 'medium';
const renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
setHeroQuality(quality);
// Low keeps phones fast: no shadows, no anti-aliasing, and a capped resolution.
const pixelRatio = () => Math.min(window.devicePixelRatio || 1, quality === 'low' ? 1.5 : 2);
renderer.setPixelRatio(pixelRatio());
renderer.shadowMap.enabled = quality !== 'low';
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xcfe6ef, quality === 'low' ? 90 : 130, quality === 'low' ? 380 : 520);
const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 2000);

const world = getWorld();
const worldView = buildWorldScene(world, renderer, quality);
scene.add(worldView.group);

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const compact = isTouch || w < 900 || h < 560;
  document.body.classList.toggle('compact', compact);
  // Width that is clear of notches and rounded corners.
  const probe = getComputedStyle($('safeprobe'));
  const usable = w - (parseFloat(probe.paddingLeft) || 0) - (parseFloat(probe.paddingRight) || 0);
  document.body.classList.toggle('narrow', compact && usable < 700);
  // Touch controls scale with the screen: smaller on a short phone screen
  // (browser bar showing), larger on tablets. The minimap shrinks with them.
  const root = document.documentElement.style;
  root.setProperty('--ts', Math.max(0.76, Math.min(1.3, h / 360, usable / 640)).toFixed(3));
  root.setProperty('--mm', Math.round(Math.min(104, h * 0.27)) + 'px');
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

// ------------------------------------------------------------------- systems
const net = new Net();
const input = new Input(canvas, settings);
const hud = new Hud(worldView.mapCanvas);
const audio = new GameAudio();
audio.setVolume(settings.vol);

const app = {
  scene, camera, renderer, world, worldView, net, input, hud, audio, settings,
  game: null,
  screen: 'menu',
  mode: 'quick',
  showPause,
};
window.__pls = app; // handy for debugging and automated smoke tests

document.body.classList.toggle('touch', isTouch);

function setScreen(name) {
  app.screen = name;
  $('menu').classList.toggle('hidden', name !== 'menu');
  $('lobby').classList.toggle('hidden', name !== 'lobby');
  $('result').classList.toggle('hidden', name !== 'result');
  $('death').classList.add('hidden');
  $('pause').classList.add('hidden');
  input.paused = false;
  $('banner').classList.add('hidden');
  const playing = name === 'game';
  hud.show(playing);
  $('touch').classList.toggle('hidden', !(playing && isTouch));
  document.body.classList.toggle('ingame', playing);
  input.enabled = playing;
  if (!playing) input.unlock();
  // Hold the connection only while it is needed: in a lobby or a match.
  const keep = playing || name === 'lobby';
  net.setKeep(keep);
  clearTimeout(app.idleTimer);
  if (!keep) app.idleTimer = setTimeout(() => net.close(), 45000);
  $('netstatus').classList.add('hidden');
}

function endGame() {
  if (app.game) {
    app.game.dispose();
    app.game = null;
  }
}

function toMenu(error) {
  endGame();
  setScreen('menu');
  $('menu-error').textContent = error || '';
}

function leaveMatch() {
  net.send({ t: 'leave' });
  toMenu();
}

function showPause(on) {
  if (app.screen !== 'game') return;
  if (on && !$('death').classList.contains('hidden')) return;
  $('pause').classList.toggle('hidden', !on);
  input.paused = on;
  if (on) {
    input.fire = false;
    input.ads = false;
    input.keys.clear();
    input.unlock();
  } else {
    input.lock();
  }
}

async function join(mode) {
  audio.unlock();
  audio.ui('click');
  if (app.joining) return;
  settings.name = $('name').value.trim();
  settings.room = $('room').value.trim().toUpperCase();
  saveSettings();
  if (mode === 'room' && !/^[A-Z0-9]{3,12}$/.test(settings.room)) {
    $('menu-error').textContent = 'Enter a room code of 3-12 letters or digits and share it with friends.';
    return;
  }
  $('menu-error').textContent = '';
  app.mode = mode;
  clearTimeout(app.idleTimer);
  app.joining = true;
  if (isTouch) {
    // Phones: go fullscreen landscape when the browser allows it. This has to
    // happen here, straight from the tap; after waiting for the connection the
    // browser no longer counts it as the player's own action and refuses.
    const el = document.documentElement;
    try {
      const lock = () => {
        if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
      };
      const p = el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : null;
      // Locking the orientation only works once fullscreen has been entered.
      if (p && p.then) p.then(lock, () => {});
      else lock();
    } catch { /* not supported: the layout also fits with the browser bar showing */ }
  }
  $('conn').textContent = 'Connecting to the game server...';
  try {
    await net.connect();
  } catch {
    $('conn').textContent = '';
    $('menu-error').textContent = 'Could not reach the game server. Check your connection and try again.';
    return;
  } finally {
    app.joining = false;
  }
  $('conn').textContent = '';
  // ?spawn=x,z,yaw only has an effect on servers started with DEBUG_SPAWN=1.
  const dbg = new URLSearchParams(location.search).get('spawn');
  net.send({
    t: 'join', name: settings.name, mode, room: settings.room, team: settings.team,
    skin: [profile.outfit, profile.hat, profile.hero], pid: profile.pid,
    spawn: dbg ? dbg.split(',').map(Number) : undefined,
  });
}

// ------------------------------------------------------------- menu wiring
$('name').value = settings.name;
$('room').value = settings.room;
$('play-quick').addEventListener('click', () => join('quick'));
$('play-practice').addEventListener('click', () => join('practice'));
$('play-room').addEventListener('click', () => join('room'));
$('play-watch').addEventListener('click', () => join('watch'));
// Solo / Duo / Squad.
const teamButtons = Array.from(document.querySelectorAll('#teamsize button'));
function setTeamSize(n) {
  settings.team = n === 2 || n === 4 ? n : 1;
  for (const b of teamButtons) b.classList.toggle('on', Number(b.dataset.team) === settings.team);
  saveSettings();
}
for (const b of teamButtons) b.addEventListener('click', () => setTeamSize(Number(b.dataset.team)));
setTeamSize(settings.team);
const TEAM_NAMES = { 1: 'Solo', 2: 'Duo', 4: 'Squad' };

// An invite link (?room=CODE&team=2) fills in the private room for a friend.
{
  const q = new URLSearchParams(location.search);
  const code = (q.get('room') || '').toUpperCase();
  if (/^[A-Z0-9]{3,12}$/.test(code)) {
    $('room').value = code;
    settings.room = code;
    setTeamSize(Number(q.get('team')) || 1);
    $('menu-error').textContent = '';
    $('conn').textContent = `You were invited to room ${code}. Enter a name and press Private Room.`;
  }
}
$('invite-copy').addEventListener('click', async () => {
  const link = $('invite-link').value;
  try {
    await navigator.clipboard.writeText(link);
    $('invite-copy').textContent = 'Copied';
  } catch {
    $('invite-link').select();
    $('invite-copy').textContent = 'Press Ctrl+C';
  }
  setTimeout(() => { $('invite-copy').textContent = 'Copy invite link'; }, 1800);
});

// ---- profile panel
function renderProfile() {
  const lv = levelOf(profile.xp);
  $('prof-level').textContent = lv.level;
  $('prof-xp').textContent = `  -  ${lv.into} / ${lv.need} XP to the next level`;
  $('prof-bar').style.width = Math.round((lv.into / lv.need) * 100) + '%';
  const stats = [['Matches', profile.matches], ['Wins', profile.wins], ['Kills', profile.kills], ['Best', profile.best ? '#' + profile.best : '-']];
  const box = $('prof-stats');
  box.textContent = '';
  for (const [label, value] of stats) {
    const d = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = value;
    d.append(b, label);
    box.append(d);
  }
}
$('open-profile').addEventListener('click', async () => {
  renderProfile();
  $('profile').classList.remove('hidden');
  const board = $('prof-board');
  try {
    const res = await fetch('/api/ws?leaderboard=1');
    const data = await res.json();
    board.textContent = '';
    if (!data.top.length) {
      const li = document.createElement('li');
      li.className = 'dim';
      li.textContent = 'Nobody yet. Finish a match to get on the board.';
      board.append(li);
    }
    for (const row of data.top) {
      const li = document.createElement('li');
      const pts = document.createElement('span');
      pts.textContent = row.points + ' pts';
      li.append(row.name, pts);
      board.append(li);
    }
  } catch {
    board.textContent = '';
    const li = document.createElement('li');
    li.className = 'dim';
    li.textContent = 'The leaderboard could not be loaded.';
    board.append(li);
  }
});
$('prof-close').addEventListener('click', () => $('profile').classList.add('hidden'));

// ---- hero locker
let portraits = null;
const portraitList = () => {
  if (!portraits) {
    try {
      portraits = heroPortraits(renderer);
    } catch {
      portraits = [];
    }
  }
  return portraits;
};
function renderHeroChip() {
  const hero = HEROES[profile.hero];
  $('hero-chip-name').textContent = hero.name;
  $('hero-chip-role').textContent = hero.role;
  const src = portraits && portraits[profile.hero];
  if (src) $('hero-chip-img').src = src;
}
const locker = new Locker({
  el: $('heroes'), profile, save: () => saveProfile(profile), portraits: portraitList, onChange: renderHeroChip,
});
$('open-heroes').addEventListener('click', () => locker.open());
renderHeroChip();
// Portraits take a moment to draw, so wait until the menu is on screen.
setTimeout(() => {
  portraitList();
  renderHeroChip();
}, 400);
$('name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') join('quick');
});
$('room').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') join('room');
});

$('lobby-ready').addEventListener('click', () => {
  audio.unlock();
  audio.ui('click');
  net.send({ t: 'ready', v: !app.ready });
});
$('lobby-leave').addEventListener('click', leaveMatch);
$('death-spectate').addEventListener('click', () => {
  $('death').classList.add('hidden');
});
$('death-leave').addEventListener('click', leaveMatch);
$('result-again').addEventListener('click', () => join(app.mode));
$('result-menu').addEventListener('click', () => toMenu());
$('pause-resume').addEventListener('click', () => showPause(false));
$('pause-leave').addEventListener('click', leaveMatch);
// In-game controls react to pointerdown, not click: on a touch screen a click
// is only produced for the first finger, so with a thumb on the joystick a
// second finger tapping a weapon slot or the Med Kit would do nothing.
// The browser still sends a click when the finger lifts, aimed at whatever is
// under it by then. If the press changed the screen (Leave match brings up the
// menu) that click would land on a menu button, so it is swallowed.
function press(el, fn) {
  el.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const swallow = (c) => {
      c.preventDefault();
      c.stopPropagation();
    };
    window.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener('click', swallow, true), 500);
    fn(e);
  });
}
press($('pausebtn'), () => showPause(true));
press($('specnext'), () => app.game && app.game.nextSpectate());
press($('specleave'), leaveMatch);
press($('mapwrap'), () => hud.toggleMap());
press($('bigmap'), () => hud.toggleMap(false));
for (const el of document.querySelectorAll('#weapons .slot')) {
  press(el, () => input.act('slot', { n: Number(el.dataset.slot) }));
}
for (const el of document.querySelectorAll('#belt [data-heal]')) {
  press(el, () => input.act('heal', { k: el.dataset.heal }));
}
for (const el of document.querySelectorAll('#belt [data-throw]')) {
  press(el, () => input.act('throw', { k: el.dataset.throw }));
}

$('set-sens').value = settings.sens;
$('set-vol').value = settings.vol;
$('set-quality').value = quality;
$('set-invert').checked = settings.invert;
$('set-sens').addEventListener('input', (e) => {
  settings.sens = Number(e.target.value);
  saveSettings();
});
$('set-vol').addEventListener('input', (e) => {
  settings.vol = Number(e.target.value);
  audio.setVolume(settings.vol);
  saveSettings();
});
$('set-invert').addEventListener('change', (e) => {
  settings.invert = e.target.checked;
  saveSettings();
});
$('set-quality').addEventListener('change', (e) => {
  settings.quality = e.target.value;
  saveSettings();
  hud.announce('Graphics quality will change the next time the page loads', 3500);
});

// --------------------------------------------------------------- networking
net.on('reconnecting', () => {
  $('netstatus').textContent = 'Connection lost. Reconnecting...';
  $('netstatus').classList.remove('hidden');
});
net.on('reconnected', () => $('netstatus').classList.add('hidden'));
net.on('lost', () => {
  if (app.screen !== 'menu' && app.screen !== 'result') toMenu('Connection to the server was lost.');
});
// We resumed a session, but its match is over.
net.on('idle', () => {
  if (app.screen !== 'menu' && app.screen !== 'result') toMenu('That match has ended.');
});
net.on('error', (m) => {
  if (app.screen === 'menu' || app.screen === 'result') {
    setScreen('menu');
    $('menu-error').textContent = String(m.msg || 'Something went wrong.');
  }
});

net.on('lobby', (m) => {
  if (app.game) endGame();
  if (app.screen !== 'lobby') setScreen('lobby');
  app.ready = m.ready;
  const titles = { quick: 'Quick Match', practice: 'Practice', room: 'Private Room ' + (m.room || '') };
  $('lobby-title').textContent = (titles[m.mode] || 'Lobby') + ' - ' + (TEAM_NAMES[m.teamSize] || 'Solo');
  const humans = m.players.length;
  const teamNote = m.teamSize > 1 ? ` Teams of ${m.teamSize}; players who join together share a team.` : '';
  $('lobby-sub').textContent = (m.mode === 'practice'
    ? 'You and bots against bots.'
    : `${humans} of ${m.max} players${m.bots ? ', bots fill the empty seats' : ''}. Ready up to start sooner.`) + teamNote;
  $('lobby-count').textContent = m.startsIn === null ? 'Waiting for another player' : m.startsIn > 0 ? 'Starts in ' + m.startsIn : 'Starting...';
  $('lobby-invite').classList.toggle('hidden', m.mode !== 'room');
  if (m.mode === 'room') $('invite-link').value = `${location.origin}/?room=${m.room}${m.teamSize > 1 ? '&team=' + m.teamSize : ''}`;
  const list = $('lobby-players');
  list.textContent = '';
  let meMarked = false;
  for (const p of m.players) {
    const li = document.createElement('li');
    li.textContent = p.name;
    if (!meMarked && p.name === m.you && p.ready === m.ready) {
      li.classList.add('me');
      meMarked = true;
    }
    const em = document.createElement('em');
    em.textContent = p.ready ? 'READY' : '';
    li.append(em);
    list.append(li);
  }
  $('lobby-ready').textContent = m.ready ? 'Not ready' : 'Ready';
});

net.on('start', (m) => {
  // After a reconnect the match is rebuilt from the server's state, keeping
  // the direction the player was looking in.
  const view = m.resume && app.game ? [input.yaw, input.pitch] : null;
  endGame();
  app.mode = m.mode || app.mode;
  setScreen('game');
  app.game = new Game(app, m);
  if (view) {
    input.yaw = view[0];
    input.pitch = view[1];
  } else if (m.watching) {
    hud.announce('Watching a live match', 3000);
  } else if (!m.resume && !isTouch && !input.locked) {
    hud.announce('Click to look around. Steer your parachute with WASD', 5000);
  }
});

net.on('s', (m) => {
  if (app.game) app.game.onSnapshot(m);
});

net.on('dead', (m) => {
  if (!app.game) return;
  $('death-place').textContent = '';
  if (m.place > 0) {
    $('death-place').append('#' + m.place);
    const small = document.createElement('small');
    small.textContent = ' of ' + m.total + (m.teamMode ? ' teams' : '');
    $('death-place').append(small);
  } else {
    // Out, but the team is still in the match.
    const small = document.createElement('small');
    small.textContent = 'Your team is still fighting. Watch them!';
    $('death-place').append(small);
  }
  $('death-by').textContent = m.killer ? `${m.killer} got you ${causeText(m.cause)}` : m.cause === 'zone' ? 'The zone got you.' : 'You are out.';
  $('death-stats').textContent = `${m.kills} kill${m.kills === 1 ? '' : 's'}  -  ${m.damage} damage dealt`;
  $('pause').classList.add('hidden');
  input.paused = false;
  hud.toggleMap(false);
  $('death').classList.remove('hidden');
  input.unlock();
});

net.on('end', (m) => {
  const game = app.game;
  if (!game) return;
  game.ended = true;
  const won = m.you && m.you.place === 1;
  $('death').classList.add('hidden');
  $('pause').classList.add('hidden');
  input.paused = false;
  input.unlock();
  const banner = $('banner');
  banner.querySelector('h1').textContent = won ? 'VICTORY' : 'MATCH OVER';
  const team = m.teamSize > 1;
  const winners = m.winner ? (team ? m.winner.names.join(', ') : m.winner.name) : '';
  banner.querySelector('p').textContent = won
    ? (team ? 'Your team is the last one standing!' : 'You are the last one standing!')
    : (winners ? winners + (team ? ' are' : ' is') + ' the last standing' : '');
  banner.classList.remove('hidden');
  audio.ui(won ? 'win' : 'click');
  clearTimeout(app.resultTimer);
  app.resultTimer = setTimeout(() => {
    if (app.game !== game) return;
    endGame();
    setScreen('result');
    const title = $('result-title');
    title.textContent = won ? 'VICTORY' : m.you ? `#${m.you.place} of ${m.total}${team ? ' teams' : ''}` : 'Match over';
    title.className = won ? 'good' : '';
    $('result-sub').textContent = m.you
      ? `${m.you.kills} kill${m.you.kills === 1 ? '' : 's'}  -  ${m.you.damage} damage dealt` + (won ? '' : winners ? `  -  winner: ${winners}` : '')
      : '';
    // Progression: every finished match earns experience.
    $('result-xp').textContent = '';
    if (m.you && m.you.place > 0 && !game.recorded) {
      game.recorded = true;
      const r = recordMatch(profile, { place: m.you.place, total: m.total, kills: m.you.kills, damage: m.you.damage, won });
      $('result-xp').textContent = `+${r.gained} XP`
        + (r.leveledUp ? `  -  Level ${r.level}!` + (r.unlocked.length ? ' Unlocked: ' + r.unlocked.join(', ') : '') : `  -  Level ${r.level}`);
    }
    const body = document.querySelector('#result-table tbody');
    body.textContent = '';
    for (const r of m.rows) {
      const tr = document.createElement('tr');
      if (m.you && r.id === m.you.id) tr.classList.add('me');
      if (team && m.you && r.team === m.you.team) tr.classList.add('mate');
      const cells = [r.place, (team ? 'T' + r.team + '  ' : '') + r.name, r.kills, r.damage];
      cells.forEach((c, i) => {
        const td = document.createElement('td');
        td.textContent = c;
        if (i === 1 && r.bot) {
          const tag = document.createElement('i');
          tag.textContent = 'BOT';
          td.append(tag);
        }
        tr.append(td);
      });
      body.append(tr);
    }
  }, won ? 4200 : 2800);
});

// Closing the tab gives up the seat at once instead of after the rejoin window.
window.addEventListener('pagehide', (e) => {
  if (!e.persisted) net.send({ t: 'leave' });
});

// ------------------------------------------------------------------ main loop
let last = performance.now();
let menuAngle = 0.6;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (app.game) {
    app.game.frame(dt);
  } else {
    // Slow fly-around of the island behind the menus.
    menuAngle += dt * 0.035;
    const r = 215;
    camera.position.set(Math.cos(menuAngle) * r, 78, Math.sin(menuAngle) * r);
    camera.lookAt(0, 6, 0);
    worldView.follow(Math.cos(menuAngle) * 60, 4, Math.sin(menuAngle) * 60);
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(frame);

// Keep the screen awake on phones while playing, where supported.
if (navigator.wakeLock) {
  const wake = () => navigator.wakeLock.request('screen').catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wake();
  });
  window.addEventListener('pointerdown', wake, { once: true });
}
