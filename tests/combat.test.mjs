// combat.test.mjs — unit tests for Rival Rumble's pure combat simulation.
// Run with: node --test tests/combat.test.mjs
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createMatch, scaledDamage, stepMatch } from '../game/src/combat.js';
import { FIGHTERS, frameAdvantageOnBlock, frameAdvantageOnHit } from '../game/src/fighters.js';
import { movePhase } from '../game/src/moves.js';

function blankInput() {
  return { left: false, right: false, up: false, down: false, upPressed: false, tapLeft: false, tapRight: false, light: false, heavy: false, special: false, super: false };
}

// Step the match into the fighting phase, fighters standing close together.
function freshMatch(aId = 'kess', bId = 'bram') {
  const match = createMatch(FIGHTERS[aId], FIGHTERS[bId], {});
  match.a.x = 500;
  match.b.x = 560;
  for (let i = 0; i < 105; i += 1) stepMatch(match, blankInput(), blankInput());
  assert.equal(match.phase, 'fight');
  return match;
}

function step(match, aMut, bMut, n = 1) {
  for (let i = 0; i < n; i += 1) {
    const a = blankInput();
    const b = blankInput();
    if (aMut) aMut(a, i);
    if (bMut) bMut(b, i);
    stepMatch(match, a, b);
  }
}

describe('damage and hitboxes', () => {
  it('a light attack damages the opponent when in range', () => {
    const match = freshMatch();
    const hpBefore = match.b.hp;
    step(match, (a) => { a.light = true; }, null, 12);
    assert.ok(match.b.hp < hpBefore, `hp ${hpBefore} -> ${match.b.hp}`);
    assert.equal(match.b.hp, hpBefore - 18);
  });

  it('an attack whiffs out of range and deals no damage', () => {
    const match = freshMatch();
    match.b.x = 1000; // far beyond Kess's 78px light reach
    const hpBefore = match.b.hp;
    step(match, (a) => { a.light = true; }, null, 20);
    assert.equal(match.b.hp, hpBefore);
  });

  it('a light chains into a second light: a real two-hit combo', () => {
    const match = freshMatch();
    // First jab, then a second jab the moment the first recovers.
    step(match, (a, i) => { if (i === 0 || i === 16) a.light = true; }, null, 30);
    assert.equal(match.a.comboDealt, 2);
    assert.equal(match.b.hp, match.b.maxHp - 36);
  });

  it('combo damage scales down from the third hit', () => {
    assert.equal(scaledDamage(10, 1), 10);
    assert.equal(scaledDamage(10, 2), 10);
    assert.equal(scaledDamage(10, 3), 9);
    assert.equal(scaledDamage(10, 5), 7);
    assert.equal(scaledDamage(10, 10), 4); // floored at 40%
    assert.equal(scaledDamage(5, 3), 5); // 4.5 rounds to 5, never below 1
  });

  it('frame advantage: a light is plus on hit and near-even on block', () => {
    const light = FIGHTERS.kess.moves.light;
    assert.ok(frameAdvantageOnHit(light) > 0, `light on-hit ${frameAdvantageOnHit(light)}`);
    assert.ok(frameAdvantageOnBlock(light) >= -4, `light on-block ${frameAdvantageOnBlock(light)}`);
    // A heavy is a commitment: very minus on block.
    assert.ok(frameAdvantageOnBlock(FIGHTERS.bram.moves.heavy) < -10);
  });
});

describe('blocking and chip damage', () => {
  it('a blocked normal deals no damage but leaves blockstun', () => {
    const match = freshMatch();
    const hpBefore = match.b.hp;
    step(match, (a, i) => { if (i === 0) a.light = true; }, (b) => { b.down = true; }, 12);
    assert.equal(match.b.hp, hpBefore);
    assert.ok(match.b.stunT > 0 || match.b.state === 'blockstun' || match.b.state === 'block');
  });

  it('a blocked special leaks chip damage through the guard', () => {
    const match = freshMatch();
    match.b.x = 700; // inside the Wind Blade's flight, outside melee range
    const hpBefore = match.b.hp;
    step(match, (a, i) => { if (i === 0) a.special = true; }, (b) => { b.down = true; }, 80);
    assert.ok(match.b.hp < hpBefore, `chip: ${hpBefore} -> ${match.b.hp}`);
    assert.equal(match.b.hp, hpBefore - 5);
  });

  it("Bram's armoured heavy eats a jab at half damage and keeps swinging", () => {
    const match = freshMatch();
    step(match, null, (b, i) => { if (i === 0) b.heavy = true; }, 10);
    assert.equal(movePhase(match.b.move, match.b.moveT), 'startup');
    const hpBefore = match.b.hp;
    step(match, (a, i) => { if (i === 0) a.light = true; }, null, 12);
    assert.equal(match.b.hp, hpBefore - 9); // 18 damage halved
    assert.equal(match.b.state, 'attack'); // no hitstun through armour
  });
});

describe('projectiles', () => {
  it('a Wind Blade flies across the stage and hits at real range', () => {
    const match = freshMatch();
    match.b.x = 900;
    const hpBefore = match.b.hp;
    step(match, (a, i) => { if (i === 0) a.special = true; }, null, 60);
    assert.ok(match.projectiles.length === 0, 'projectile spent itself on the hit');
    assert.equal(match.b.hp, hpBefore - 30);
  });

  it('a projectile dies after travelling its listed range', () => {
    const match = freshMatch();
    match.b.x = 1210; // out of the way, at the far wall
    match.b.y = 0;
    step(match, (a, i) => { if (i === 0) a.special = true; }, (b) => { b.down = true; }, 90);
    assert.equal(match.projectiles.length, 0);
  });
});

describe('rounds, timer and meter', () => {
  it('a K.O. ends the round and awards the round point', () => {
    const match = freshMatch();
    match.b.hp = 5;
    step(match, (a, i) => { if (i === 0) a.light = true; }, null, 12);
    assert.equal(match.phase, 'roundEnd');
    assert.equal(match.roundWinner, match.a);
    assert.equal(match.a.roundsWon, 1);
    assert.ok(match.slowmo > 0, 'K.O. slow motion is running');
  });

  it('time up awards the round to the healthier fighter', () => {
    const match = freshMatch();
    match.a.hp = 400;
    match.b.hp = 800;
    match.timerFrames = 3;
    step(match, null, null, 10);
    assert.equal(match.phase, 'roundEnd');
    assert.equal(match.roundWinner, match.b);
  });

  it('time up with equal health is a draw and nobody scores', () => {
    const match = freshMatch();
    match.a.hp = 450; // 50% of Kess's 900
    match.b.hp = 600; // 50% of Bram's 1200 — equal shares, a draw
    match.timerFrames = 3;
    step(match, null, null, 10);
    assert.equal(match.phase, 'roundEnd');
    assert.equal(match.roundWinner, null);
    assert.equal(match.a.roundsWon, 0);
    assert.equal(match.b.roundsWon, 0);
  });

  it('meter fills by dealing damage and a full meter buys the super', () => {
    const match = freshMatch();
    match.a.meter = 99;
    step(match, (a, i) => { if (i === 0) a.light = true; }, null, 12);
    assert.ok(match.a.meter >= 99, `meter ${match.a.meter}`);
    match.a.meter = 100;
    const hpBefore = match.b.hp;
    step(match, (a, i) => { if (i === 0) { a.light = true; a.heavy = true; a.super = true; } }, null, 40);
    // The super spends the whole 100 meter and, by design, earns none of it
    // back from its own damage — so the meter reads exactly 0 afterwards.
    assert.equal(match.a.meter, 0);
    assert.ok(hpBefore - match.b.hp >= 100, `super hit: ${hpBefore} -> ${match.b.hp}`);
  });

  it('a super cannot fire without a full meter', () => {
    const match = freshMatch();
    match.a.meter = 50;
    step(match, (a, i) => { if (i === 0) { a.light = true; a.heavy = true; a.super = true; } }, null, 12);
    assert.equal(match.a.meter, 50);
    assert.notEqual(match.a.move && match.a.move.kind, 'super');
  });

  it('light then heavy two frames later fires the super (input window)', () => {
    const match = freshMatch();
    match.a.meter = 100;
    const hpBefore = match.b.hp;
    step(match, (a, i) => { if (i === 0) a.light = true; if (i === 2) a.heavy = true; }, null, 12);
    assert.equal(match.a.move && match.a.move.kind, 'super');
    assert.equal(match.a.meter, 0); // the super spends the whole meter
    step(match, null, null, 30);
    assert.ok(hpBefore - match.b.hp >= 100, `super hit: ${hpBefore} -> ${match.b.hp}`);
  });

  it('heavy then light two frames later also fires the super (either order)', () => {
    const match = freshMatch();
    match.a.meter = 100;
    step(match, (a, i) => { if (i === 0) a.heavy = true; if (i === 2) a.light = true; }, null, 12);
    assert.equal(match.a.move && match.a.move.kind, 'super');
    assert.equal(match.a.meter, 0);
  });

  it('light alone never fires the super', () => {
    const match = freshMatch();
    match.a.meter = 100;
    step(match, (a, i) => { if (i === 0) a.light = true; }, null, 12);
    assert.equal(match.a.move && match.a.move.kind, 'light');
    assert.equal(match.a.meter, 100);
  });

  it('heavy alone never fires the super', () => {
    const match = freshMatch();
    match.a.meter = 100;
    step(match, (a, i) => { if (i === 0) a.heavy = true; }, null, 12);
    assert.equal(match.a.move && match.a.move.kind, 'heavy');
    assert.equal(match.a.meter, 100);
  });

  it('light then heavy inside the window still needs a full meter', () => {
    const match = freshMatch();
    match.a.meter = 50;
    step(match, (a, i) => { if (i === 0) a.light = true; if (i === 2) a.heavy = true; }, null, 12);
    // The light itself landed and filled some meter (50 -> 66.2), but the
    // super never fired: the meter was not spent, and the move is not a super.
    assert.ok(match.a.meter > 50 && match.a.meter < 100, `meter ${match.a.meter}`);
    assert.notEqual(match.a.move && match.a.move.kind, 'super');
  });
});

describe('input buffer and hitstop', () => {
  it('a press during recovery fires the moment the move ends (6-frame buffer)', () => {
    const match = freshMatch();
    match.b.x = 1000; // out of range, so the heavy whiffs and no hitstop skews the timing
    // Kess heavy: 14 startup + 4 active + 18 recovery = 36 frames.
    step(match, (a, i) => { if (i === 0) a.heavy = true; }, null, 32);
    assert.equal(match.a.move.id, 'heavy');
    step(match, (a, i) => { if (i === 0) a.light = true; }, null, 5);
    assert.equal(match.a.move.id, 'light');
  });

  it('hitstop freezes the clock for a beat after a clean hit', () => {
    const match = freshMatch();
    step(match, (a, i) => { if (i === 0) a.light = true; }, null, 6);
    assert.ok(match.hitstop > 0, `hitstop ${match.hitstop}`);
    const timerBefore = match.timerFrames;
    stepMatch(match, blankInput(), blankInput());
    assert.equal(match.timerFrames, timerBefore, 'the timer does not run during hitstop');
  });

  it('a full match can be played to a winner without exceptions', () => {
    const match = freshMatch('ilya', 'nyx');
    let guard = 0;
    while (match.phase !== 'matchEnd' && guard < 40000) {
      const a = blankInput();
      const b = blankInput();
      if (match.phase === 'fight') {
        a.right = match.a.x < match.b.x;
        b.left = match.b.x > match.a.x;
        if (guard % 37 === 0) a.light = true;
        if (guard % 53 === 0) b.heavy = true;
        if (guard % 71 === 0) a.special = true;
      }
      stepMatch(match, a, b);
      guard += 1;
    }
    assert.equal(match.phase, 'matchEnd');
    assert.ok(match.matchWinner, 'someone won the match');
    assert.equal(match.matchWinner.roundsWon, 2);
  });
});
