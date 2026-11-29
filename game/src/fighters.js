// fighters.js — the four original fighters of Rival Rumble: their bodies,
// colours, speeds and full move tables. Frame data is in frames at 60 fps:
// startup (frames before the hitbox appears), active (frames the hitbox is
// out), recovery (frames before the fighter can act again). Reach is in
// pixels from the fighter's centre. No DOM access here.
//
// Roster design (each fighter answers a different question in neutral):
//   Kess  — fast zoner: low health, long pokes, a quick wind projectile.
//   Bram  — slow grappler-brawler: huge health, armoured heavy, slow rock.
//   Ilya  — mid-range swordsman: longest normals, a rising anti-air heavy.
//   Nyx   — rushdown trickster: fastest, shortest reach, lunging heavy and
//            a super that teleports behind the opponent.
export const FIGHTERS = {
  kess: {
    id: 'kess',
    name: 'KESS',
    title: 'Wind Ranger',
    hp: 900,
    walkSpeed: 4.6,
    dashSpeed: 10.5,
    jumpVelocity: -13.5,
    weight: 1.0,
    // Silhouette: slim ranger, teal scarf, pale wind-blade. Colours are the
    // fighter's whole identity on screen, so each roster member owns one.
    colors: { skin: '#e8b98a', cloth: '#2fa8a0', clothDark: '#1d6f6a', accent: '#bff3ec', hair: '#3a2e22', weapon: '#d8f6f0', trim: '#ffd166' },
    blurb: 'Fast feet, long wind. Keep them out, punish the whiff.',
    moves: {
      light:   { id: 'light',   name: 'Gale Jab',     kind: 'light',   startup: 5,  active: 3, recovery: 8,  damage: 18,  reach: 78,  height: 'mid', hitstun: 18, blockstun: 8,  chip: 0, knockback: 2, cancelInto: ['special', 'super'] },
      heavy:   { id: 'heavy',   name: 'Cyclone Kick', kind: 'heavy',   startup: 14, active: 4, recovery: 18, damage: 42, reach: 118, height: 'mid', hitstun: 24, blockstun: 12, chip: 0, knockback: 6, cancelInto: ['special', 'super'] },
      special: { id: 'special', name: 'Wind Blade',   kind: 'special', startup: 16, active: 1, recovery: 20, damage: 30,  reach: 60,  height: 'mid', hitstun: 20, blockstun: 11, chip: 5, knockback: 4, projectile: { speed: 10, range: 640, width: 46, height: 18, damage: 30 }, cancelInto: ['super'] },
      super:   { id: 'super',   name: 'Tempest Rush', kind: 'super',   startup: 10, active: 12, recovery: 26, damage: 120, reach: 150, height: 'mid', hitstun: 30, blockstun: 18, chip: 18, knockback: 10, meterCost: 100, hits: 5, knockdown: true },
      jump:    { id: 'jump',    name: 'Sky Kick',     kind: 'jump',    startup: 6,  active: 6, recovery: 0,  damage: 28,  reach: 80,  height: 'mid', hitstun: 18, blockstun: 10, chip: 0, knockback: 3 },
      crouch:  { id: 'crouch',  name: 'Low Gust',     kind: 'crouch',  startup: 7,  active: 3, recovery: 10, damage: 22,  reach: 72,  height: 'low', hitstun: 18, blockstun: 9,  chip: 0, knockback: 3, cancelInto: ['special', 'super'] },
    },
  },
  bram: {
    id: 'bram',
    name: 'BRAM',
    title: 'Stone Bulwark',
    hp: 1200,
    walkSpeed: 3.2,
    dashSpeed: 8.0,
    jumpVelocity: -12.0,
    weight: 1.35,
    colors: { skin: '#c98d5f', cloth: '#8a6f4d', clothDark: '#5d4a33', accent: '#e8b04b', hair: '#2b2118', weapon: '#9c8a76', trim: '#ff7847' },
    blurb: 'Walk through their buttons. One clean slam ends the round.',
    moves: {
      light:   { id: 'light',   name: 'Stone Fist',    kind: 'light',   startup: 7,  active: 3, recovery: 10, damage: 24,  reach: 66,  height: 'mid', hitstun: 18, blockstun: 9,  chip: 0, knockback: 3, cancelInto: ['special', 'super'] },
      heavy:   { id: 'heavy',   name: 'Boulder Slam',  kind: 'heavy',   startup: 20, active: 4, recovery: 24, damage: 60, reach: 100, height: 'mid', hitstun: 24, blockstun: 14, chip: 0, knockback: 9, armorFrom: 4, armorTo: 18, knockdown: true, cancelInto: ['super'] },
      special: { id: 'special', name: 'Rock Toss',     kind: 'special', startup: 18, active: 1, recovery: 24, damage: 45, reach: 60,  height: 'mid', hitstun: 20, blockstun: 12, chip: 7, knockback: 6, projectile: { speed: 5.5, range: 520, width: 34, height: 30, damage: 45 }, cancelInto: ['super'] },
      super:   { id: 'super',   name: 'Avalanche Crush', kind: 'super', startup: 16, active: 6, recovery: 30, damage: 140, reach: 130, height: 'mid', hitstun: 30, blockstun: 18, chip: 20, knockback: 12, meterCost: 100, hits: 3, armorFrom: 0, armorTo: 16, knockdown: true },
      jump:    { id: 'jump',    name: 'Quake Drop',    kind: 'jump',    startup: 8,  active: 8, recovery: 0,  damage: 34, reach: 76,  height: 'mid', hitstun: 18, blockstun: 11, chip: 0, knockback: 5, knockdown: true },
      crouch:  { id: 'crouch',  name: 'Stone Sweep',   kind: 'crouch',  startup: 9,  active: 4, recovery: 14, damage: 28,  reach: 80,  height: 'low', hitstun: 18, blockstun: 10, chip: 0, knockback: 4, knockdown: true },
    },
  },
  ilya: {
    id: 'ilya',
    name: 'ILYA',
    title: 'Ember Swordsman',
    hp: 1000,
    walkSpeed: 4.0,
    dashSpeed: 9.5,
    jumpVelocity: -13.0,
    weight: 1.05,
    colors: { skin: '#eec39a', cloth: '#b03a2e', clothDark: '#7c241c', accent: '#ff9d45', hair: '#1f1a16', weapon: '#ffd9a0', trim: '#ffe9b0' },
    blurb: 'The longest blade on the dock. Anti-air them, then walk them down.',
    moves: {
      light:   { id: 'light',   name: 'Ember Slash',  kind: 'light',   startup: 6,  active: 3, recovery: 9,  damage: 20,  reach: 92,  height: 'mid', hitstun: 18, blockstun: 8,  chip: 0, knockback: 2, cancelInto: ['special', 'super'] },
      heavy:   { id: 'heavy',   name: 'Cinder Arc',   kind: 'heavy',   startup: 13, active: 4, recovery: 16, damage: 38, reach: 126, height: 'mid', hitstun: 24, blockstun: 12, chip: 0, knockback: 6, antiAir: true, launches: true, cancelInto: ['special', 'super'] },
      special: { id: 'special', name: 'Flame Wave',   kind: 'special', startup: 15, active: 1, recovery: 18, damage: 32, reach: 60,  height: 'mid', hitstun: 20, blockstun: 11, chip: 5, knockback: 4, projectile: { speed: 7.5, range: 580, width: 42, height: 26, damage: 32 }, cancelInto: ['super'] },
      super:   { id: 'super',   name: 'Phoenix Edge', kind: 'super',   startup: 12, active: 10, recovery: 24, damage: 125, reach: 160, height: 'mid', hitstun: 30, blockstun: 18, chip: 18, knockback: 10, meterCost: 100, hits: 4, knockdown: true },
      jump:    { id: 'jump',    name: 'Ember Dive',   kind: 'jump',    startup: 6,  active: 7, recovery: 0,  damage: 30,  reach: 84,  height: 'mid', hitstun: 18, blockstun: 10, chip: 0, knockback: 4 },
      crouch:  { id: 'crouch',  name: 'Ash Sweep',    kind: 'crouch',  startup: 8,  active: 3, recovery: 12, damage: 24,  reach: 84,  height: 'low', hitstun: 18, blockstun: 9,  chip: 0, knockback: 3, cancelInto: ['special', 'super'] },
    },
  },
  nyx: {
    id: 'nyx',
    name: 'NYX',
    title: 'Shadow Trickster',
    hp: 850,
    walkSpeed: 5.2,
    dashSpeed: 12.0,
    jumpVelocity: -14.0,
    weight: 0.9,
    colors: { skin: '#d9a06f', cloth: '#5b4a8a', clothDark: '#372a55', accent: '#c77dff', hair: '#14101f', weapon: '#b388ff', trim: '#7dffd4' },
    blurb: 'Blink in, cut twice, vanish. Never stand still long enough to be hit.',
    moves: {
      light:   { id: 'light',   name: 'Shadow Flick', kind: 'light',   startup: 4,  active: 2, recovery: 7,  damage: 15,  reach: 60,  height: 'mid', hitstun: 18, blockstun: 8,  chip: 0, knockback: 1, cancelInto: ['special', 'super'] },
      heavy:   { id: 'heavy',   name: 'Umbral Lunge', kind: 'heavy',   startup: 12, active: 4, recovery: 15, damage: 32,  reach: 136, height: 'mid', hitstun: 24, blockstun: 11, chip: 0, knockback: 5, lunge: 6, cancelInto: ['special', 'super'] },
      special: { id: 'special', name: 'Shade Bolt',   kind: 'special', startup: 12, active: 1, recovery: 14, damage: 24,  reach: 60,  height: 'mid', hitstun: 20, blockstun: 10, chip: 4, knockback: 3, projectile: { speed: 12, range: 640, width: 40, height: 14, damage: 24 }, cancelInto: ['super'] },
      super:   { id: 'super',   name: 'Duskfall Veil', kind: 'super', startup: 8,  active: 14, recovery: 22, damage: 110, reach: 140, height: 'mid', hitstun: 30, blockstun: 18, chip: 16, knockback: 10, meterCost: 100, hits: 6, teleportBehind: true, knockdown: true },
      jump:    { id: 'jump',    name: 'Night Slash',  kind: 'jump',    startup: 5,  active: 6, recovery: 0,  damage: 24,  reach: 72,  height: 'mid', hitstun: 18, blockstun: 10, chip: 0, knockback: 3 },
      crouch:  { id: 'crouch',  name: 'Dusk Trip',    kind: 'crouch',  startup: 6,  active: 3, recovery: 9,  damage: 18,  reach: 68,  height: 'low', hitstun: 18, blockstun: 9,  chip: 0, knockback: 3, cancelInto: ['special', 'super'] },
    },
  },
};

export const FIGHTER_ORDER = ['kess', 'bram', 'ilya', 'nyx'];

export function fighterDef(id) {
  const def = FIGHTERS[id];
  if (!def) throw new Error(`unknown fighter: ${id}`);
  return def;
}

// Frame advantage of a move on block, assuming it connects on its first
// active frame: positive means the attacker recovers first (plus frames).
export function frameAdvantageOnBlock(move) {
  return move.blockstun - (move.active - 1 + move.recovery);
}

// Frame advantage of a move on hit, same assumption.
export function frameAdvantageOnHit(move) {
  return move.hitstun - (move.active - 1 + move.recovery);
}
