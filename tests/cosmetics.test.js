// The hero roster, outfits and hats, and how choices are checked.

import test from 'node:test';
import assert from 'node:assert/strict';
import { HEROES, OUTFITS, HATS, SIGNATURE, cleanSkin, botSkin, levelOf } from '../shared/cosmetics.js';
import { BOT_NAMES } from '../server/bot.js';

test('there are eight heroes with their own names, two open from the start', () => {
  assert.equal(HEROES.length, 8);
  const names = HEROES.map((h) => h.name);
  assert.equal(new Set(names).size, 8, 'names are unique');
  for (const n of names) assert.ok(!BOT_NAMES.includes(n), `${n} is not also a bot name`);
  assert.equal(HEROES.filter((h) => h.level === 1).length, 2);
  for (let i = 1; i < HEROES.length; i++) assert.ok(HEROES[i].level >= HEROES[i - 1].level, 'listed in unlock order');
  for (const h of HEROES) {
    assert.ok(h.role && h.bio && h.build && h.hair && h.top && h.bottom && h.shoes, `${h.name} is complete`);
    assert.ok(h.build.height > 0.9 && h.build.height < 1.1, `${h.name} stays close to the hitbox height`);
  }
});

test('the Signature outfit is last, so saved outfit numbers keep their meaning', () => {
  assert.equal(SIGNATURE, OUTFITS.length - 1);
  assert.equal(OUTFITS[SIGNATURE].shirt, null);
  assert.equal(OUTFITS[0].name, 'Field Green');
  assert.equal(OUTFITS[9].name, 'Night Ops');
});

test('skins are checked: old two-part choices still work, bad heroes are dropped', () => {
  assert.deepEqual(cleanSkin([3, 1]), [3, 1]);
  assert.deepEqual(cleanSkin([3, 1, 7]), [3, 1, 7]);
  assert.deepEqual(cleanSkin([SIGNATURE, HATS.length - 1, 0]), [SIGNATURE, HATS.length - 1, 0]);
  assert.equal(cleanSkin([3, 1, 8]), null);
  assert.equal(cleanSkin([3, 1, -1]), null);
  assert.equal(cleanSkin([OUTFITS.length, 0, 0]), null);
  assert.equal(cleanSkin([0, HATS.length, 0]), null);
  assert.equal(cleanSkin('kavi'), null);
  assert.deepEqual(cleanSkin(['2', '1', '3']), [2, 1, 3], 'numbers sent as text are read as numbers');
});

test('bots get a valid hero from their id, the same every time, spread over the roster', () => {
  const seen = new Set();
  for (let id = 1; id <= 200; id++) {
    const s = botSkin(id);
    assert.deepEqual(cleanSkin(s), s);
    assert.deepEqual(botSkin(id), s);
    seen.add(s[2]);
  }
  assert.equal(seen.size, HEROES.length, 'every hero shows up');
  for (const start of [1, 2, 40, 1001]) {
    const run = new Set([...Array(8)].map((_, i) => botSkin(start + i)[2]));
    assert.equal(run.size, 8, `eight bots in a row (from id ${start}) are eight different heroes`);
  }
  const plain = [...Array(300)].filter((_, i) => botSkin(i + 1)[0] !== SIGNATURE).length;
  assert.ok(plain > 60 && plain < 140, `some bots wear plain outfits (${plain} of 300)`);
});

test('heroes unlock with levels the game can reach', () => {
  const top = Math.max(...HEROES.map((h) => h.level));
  let xp = 0;
  while (levelOf(xp).level < top) xp += 50;
  assert.ok(xp < 10000, 'the last hero unlocks within a few dozen matches');
});
