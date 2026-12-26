// Outfits and hats players can unlock by levelling up. Purely cosmetic: they
// never change hitboxes or stats. Shared so the server can validate choices.

// Outfit colours repaint a hero's top and trousers. "Signature" keeps the
// hero's own colours; it comes last so saved choices keep their numbers.
export const OUTFITS = [
  { name: 'Field Green', shirt: 0x7fb341, pants: 0x2f3a56, level: 1 },
  { name: 'Harbour Blue', shirt: 0x3d7ed9, pants: 0x3a3a3a, level: 1 },
  { name: 'Brick Red', shirt: 0xd94f3d, pants: 0x5a4632, level: 2 },
  { name: 'Saffron', shirt: 0xe0a030, pants: 0xe8e0c8, level: 3 },
  { name: 'Teal Coast', shirt: 0x2aa7a0, pants: 0x2f3a56, level: 4 },
  { name: 'Violet Dusk', shirt: 0x8e5bd0, pants: 0x3a3a3a, level: 5 },
  { name: 'White Veshti', shirt: 0xf0ede4, pants: 0xe8e0c8, level: 6 },
  { name: 'Slate', shirt: 0x596673, pants: 0x2e5a3a, level: 7 },
  { name: 'Rose', shirt: 0xd65a9c, pants: 0x6b3a3a, level: 8 },
  { name: 'Night Ops', shirt: 0x22262b, pants: 0x1c1f24, level: 10 },
  { name: 'Signature', shirt: null, pants: null, level: 1 },
];
export const SIGNATURE = OUTFITS.length - 1;

export const HATS = [
  { name: 'No hat', level: 1 },
  { name: 'Cap', level: 2, color: 0xc0392b },
  { name: 'Headband', level: 4, color: 0xf2c14e },
  { name: 'Straw Hat', level: 6, color: 0xd9c48a },
  { name: 'Helmet', level: 9, color: 0x4f5a3c },
];

// The heroes. Every one of them is original to this game. Looks only: all
// heroes have the same hitbox, speed and health.
//
// build: proportions, in metres (half widths and depths). height scales the
// whole skeleton a little; the hitbox does not change.
// hair.style: crop, ponytail, bun, fade, braid, bald, curly, bob.
// top.type: jacket, tank, hoodie, tee, kurta, padded, shirt.
// bottom.type: cargo, work, jeans, shorts, slim, capri, joggers.
// shoes.type: sneakers, boots, hightops, sandals.
export const HEROES = [
  {
    name: 'Kavi', role: 'Scout', level: 1,
    bio: 'First off the plane and first to the loot. Never stands still for long.',
    build: { height: 0.975, shoulders: 0.175, chest: [0.15, 0.1], waist: [0.118, 0.085], hips: [0.15, 0.1], arm: 0.036, leg: 0.058, neck: 0.04, bust: 0.022, jaw: 0.86, brow: 0.6 },
    skin: 0xa86b45, eyes: 0x3a2516,
    hair: { style: 'ponytail', color: 0x1d130e },
    top: { type: 'jacket', color: 0x22a39a, inner: 0xf2efe6, trim: 0x16404a },
    bottom: { type: 'cargo', color: 0x3c4352 },
    shoes: { type: 'sneakers', color: 0xf2f2f2, sole: 0xf26b3a },
    extras: ['goggles'],
  },
  {
    name: 'Velu', role: 'Mechanic', level: 1,
    bio: 'Fixes anything with an engine, and drives it harder than anyone.',
    build: { height: 0.96, shoulders: 0.215, chest: [0.185, 0.13], waist: [0.17, 0.125], hips: [0.165, 0.115], arm: 0.047, leg: 0.068, neck: 0.055, bust: 0, jaw: 1.06, brow: 1, belly: 0.025 },
    skin: 0x7a4a2e, eyes: 0x24160e,
    hair: { style: 'crop', color: 0x15100c, moustache: true },
    top: { type: 'tank', color: 0x7b8a46, trim: 0x55602f },
    bottom: { type: 'work', color: 0x2f3a56 },
    shoes: { type: 'boots', color: 0x5a3a22, sole: 0x2a1e16 },
    extras: ['rag', 'gloves'],
  },
  {
    name: 'Leela', role: 'Medic', level: 2,
    bio: 'Patches up her squad mid-fight. Carries more bandages than bullets.',
    build: { height: 0.965, shoulders: 0.172, chest: [0.148, 0.102], waist: [0.115, 0.085], hips: [0.155, 0.105], arm: 0.035, leg: 0.058, neck: 0.04, bust: 0.026, jaw: 0.84, brow: 0.55 },
    skin: 0xc68e62, eyes: 0x4a2f1c,
    hair: { style: 'bun', color: 0x2b1a12 },
    top: { type: 'hoodie', color: 0xf0ede6, trim: 0xd23b3b },
    bottom: { type: 'jeans', color: 0x3d5a80 },
    shoes: { type: 'sneakers', color: 0xd23b3b, sole: 0xf2f2f2 },
    extras: ['medic', 'earrings'],
  },
  {
    name: 'Dev', role: 'Runner', level: 3,
    bio: 'Outran the zone in every match he has ever played. So he says.',
    build: { height: 1.01, shoulders: 0.19, chest: [0.16, 0.108], waist: [0.125, 0.09], hips: [0.14, 0.098], arm: 0.039, leg: 0.06, neck: 0.044, bust: 0, jaw: 0.98, brow: 0.9 },
    skin: 0x8d5a3b, eyes: 0x24160e,
    hair: { style: 'fade', color: 0x120d0a },
    top: { type: 'tee', color: 0xf2b134, trim: 0x1d2a44 },
    bottom: { type: 'shorts', color: 0x1d2a44, socks: 0xf2f2f2 },
    shoes: { type: 'hightops', color: 0x2f6fd6, sole: 0xf2f2f2 },
    extras: ['headphones', 'wristbands'],
  },
  {
    name: 'Tara', role: 'Sharpshooter', level: 4,
    bio: 'Patient, precise and very hard to find. Prefers the high ground.',
    build: { height: 1.0, shoulders: 0.172, chest: [0.146, 0.1], waist: [0.112, 0.082], hips: [0.152, 0.102], arm: 0.034, leg: 0.057, neck: 0.039, bust: 0.024, jaw: 0.82, brow: 0.5 },
    skin: 0x9c6440, eyes: 0x2e1c10,
    hair: { style: 'braid', color: 0x140e0b },
    top: { type: 'kurta', color: 0x8e2f4a, trim: 0xe0b44c },
    bottom: { type: 'slim', color: 0xe8e0c8 },
    shoes: { type: 'sandals', color: 0x6b4428, sole: 0x3a2516 },
    extras: ['scarf'],
  },
  {
    name: 'Raghu', role: 'Heavy', level: 5,
    bio: 'Walks through doors, not around them. Gentle when off duty.',
    build: { height: 1.03, shoulders: 0.235, chest: [0.2, 0.14], waist: [0.185, 0.14], hips: [0.17, 0.12], arm: 0.053, leg: 0.074, neck: 0.062, bust: 0, jaw: 1.12, brow: 1.1, belly: 0.04 },
    skin: 0x6e432a, eyes: 0x1c120c,
    hair: { style: 'bald', color: 0x2a2420, beard: true },
    top: { type: 'padded', color: 0x4f5a3c, trim: 0x2f3626 },
    bottom: { type: 'cargo', color: 0x8a7a56 },
    shoes: { type: 'boots', color: 0x24201c, sole: 0x141210 },
    extras: ['tags', 'pouches'],
  },
  {
    name: 'Selvi', role: 'Captain', level: 6,
    bio: 'Thirty years on the harbour. Knows every rock and every hiding place.',
    build: { height: 0.955, shoulders: 0.182, chest: [0.162, 0.112], waist: [0.14, 0.1], hips: [0.165, 0.112], arm: 0.04, leg: 0.062, neck: 0.043, bust: 0.026, jaw: 0.9, brow: 0.65, belly: 0.012 },
    skin: 0x8a5636, eyes: 0x2a1a10,
    hair: { style: 'curly', color: 0x3c3632 },
    top: { type: 'shirt', color: 0x5d8fb3, trim: 0xf2efe6 },
    bottom: { type: 'capri', color: 0xd8c8a0 },
    shoes: { type: 'sandals', color: 0x3a2a1e, sole: 0x22180f },
    extras: ['glasses', 'bangles'],
  },
  {
    name: 'Shade', role: 'Infiltrator', level: 8,
    bio: 'Nobody knows where Shade came from. Nobody hears Shade coming.',
    build: { height: 0.985, shoulders: 0.178, chest: [0.152, 0.104], waist: [0.12, 0.088], hips: [0.145, 0.1], arm: 0.037, leg: 0.059, neck: 0.041, bust: 0.008, jaw: 0.9, brow: 0.7 },
    skin: 0xb5784f, eyes: 0x6b8f3a,
    hair: { style: 'bob', color: 0x101014 },
    top: { type: 'hoodie', color: 0x2a2d33, trim: 0x6ee0c0, hood: true },
    bottom: { type: 'joggers', color: 0x18191c },
    shoes: { type: 'sneakers', color: 0x18191c, sole: 0x6ee0c0 },
    extras: ['mask'],
  },
];

// A bot's hero and outfit, the same on every client: [outfit, hat, hero].
// Any eight bots with consecutive ids are eight different heroes; about a
// third wear one of the plain outfits instead of their signature look.
export function botSkin(id) {
  let h = Math.imul(id ^ (id >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = (h ^ (h >>> 16)) >>> 0;
  const hero = (((id * 5 + 3) % HEROES.length) + HEROES.length) % HEROES.length;
  const outfit = h % 3 === 0 ? (h >>> 4) % SIGNATURE : SIGNATURE;
  return [outfit, 0, hero];
}

// Experience needed to go from level n to n + 1 grows by 100 each level.
export function levelOf(xp) {
  let level = 1;
  let need = 100;
  let left = Math.max(0, Math.floor(xp));
  while (left >= need) {
    left -= need;
    level++;
    need += 100;
  }
  return { level, into: left, need };
}

// Experience (and ranked points) earned for one match.
export function matchXp({ place, total, kills, damage, won }) {
  const placing = total > 1 ? Math.round(60 * (1 - (place - 1) / (total - 1))) : 0;
  return 15 + kills * 20 + Math.round(damage / 10) + placing + (won ? 100 : 0);
}

// Returns a valid [outfit, hat] or [outfit, hat, hero], or null.
export function cleanSkin(skin) {
  if (!Array.isArray(skin)) return null;
  const o = skin[0] | 0;
  const h = skin[1] | 0;
  if (o < 0 || o >= OUTFITS.length || h < 0 || h >= HATS.length) return null;
  if (skin.length < 3) return [o, h];
  const c = skin[2] | 0;
  if (c < 0 || c >= HEROES.length) return null;
  return [o, h, c];
}
