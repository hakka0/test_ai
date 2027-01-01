import { wholeClips, wholeFrame, wholeBattleFrame } from '../public/js/whole-frames.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UNIT_BY_KEY } from '../public/js/data.js';
import { training, pixelDrills, pixelVariants } from '../public/js/ex-lab-battle.js';
import { pixelIndex, statusRows } from '../public/js/ex-pixel-index.js';
import { pixelSkill } from '../public/js/ex-pixel-rules.js';
import { attackClock, exFrame, motionScene } from '../public/js/ex-motion-view.js';
import { statuses } from '../public/js/ex-effects.js';

const ids = Object.keys(pixelIndex);
const practice = (id, star = 1, choice = 0) => training(id, star, undefined, false, false, true, choice);
function run(s, until = s.last) {
  while (s.frame < until) s.step();
  return s;
}

test('Every reference maps to one sprite strip, impact row and PC exercise', () => {
  const media = (name) => readFileSync(new URL('../public/ex-pixel/' + name, import.meta.url));
  const check = (name, w, h) => {
    const png = media(name + '.png');
    assert.equal(png.readUInt32BE(16), w, name);
    assert.equal(png.readUInt32BE(20), h, name);
  };
  assert.equal(new Set(ids.map((id) => pixelIndex[id].student)).size, 81);
  assert.equal(new Set(ids.map((id) => pixelIndex[id].group)).size, 82);
  assert.deepEqual(Object.keys(pixelDrills), ids);
  const layers = JSON.parse(media('layers.json'));
  assert.deepEqual(layers.status, statusRows);
  check('impact', 64 * 12, 64 * ids.length);
  check('status', 24 * 8, 24 * statusRows.length);
  check('avatars', 52, 56 * ids.length);
  for (const id of ids) {
    check('actors/' + id, 88 * 32, 88 * 6);
    assert.equal(layers.impact[pixelIndex[id].impact], id);
    assert.ok(
      pixelIndex[id].common.every((key) => statusRows.includes(key)),
      id
    );
  }
});

test('Every star and selectable condition resolves the authored steps at the scheduled ticks', () => {
  let count = 0;
  for (const id of ids) {
    for (let choice = 0; choice < (pixelVariants[id]?.length ?? 1); choice++) {
      for (let star = 1; star <= 3; star++) {
        const s = run(practice(id, star, choice));
        const steps = s.caster.skill.rules[s.variant].steps;
        const impacts = s.visuals.filter((v) => !v.warning && !v.pulse);
        assert.deepEqual(
          impacts.map((v) => v.start),
          steps.map((step) => 1 + step.atTick),
          id
        );
        assert.ok(
          impacts.some((v) => v.selected.length),
          id
        );
        assert.equal(s.battle.ruleCombat.pending.length, 0, id);
        assert.ok(
          s.units.every((u) => [u.hp, u.shield, u.damageDealt, u.healDone].every(Number.isFinite)),
          id
        );
        for (const v of s.visuals.filter((v) => v.warning && !v.field)) {
          assert.equal(impacts[v.phase].area, v.area, id);
        }
        count++;
      }
    }
  }
  assert.equal(count, 255);
});

test('All split attacks keep the PC damage coefficient and leave the regular rules intact', () => {
  const budget = (rule) =>
    rule.steps
      .flatMap((s) => s.effects)
      .filter((e) => ['damage', 'healthDamage'].includes(e.kind))
      .reduce((sum, e) => sum + e.attack, 0);
  for (const id of ids) {
    const def = UNIT_BY_KEY[pixelIndex[id].student];
    const baseline = structuredClone(def.skill);
    const skill = pixelSkill(id);
    skill.rules.forEach((r, i) => {
      const expected = id === 'toki' ? 0 : budget(baseline.rules[i]);
      assert.ok(Math.abs(expected - budget(r)) < 1e-8, id);
      assert.ok(
        r.steps.every((s) => s.delay >= 0 && Number.isFinite(s.atTick)),
        id
      );
    });
    assert.deepEqual(def.skill, baseline);
    assert.notEqual(def.skill, skill);
  }
});

test('Barrage, chained meteor, armor transition, conditional damage and control', () => {
  const hina = run(practice('hina'));
  assert.equal(hina.events.length, 10);
  assert.equal(hina.log.length, 40);
  const mika = pixelSkill('mika').rules[0].steps;
  assert.equal(mika.length, 11);
  assert.equal(mika.at(-1).at, 124);
  assert.equal(mika.at(-1).effects[0].attack, mika[0].effects[0].attack * 10);
  assert.equal(run(practice('toki')).caster.damageDealt, 0);
  assert.equal(run(practice('toki_armed')).events.length, 10);
  assert.ok(run(practice('neru', 1, 1)).caster.damageDealt > run(practice('neru')).caster.damageDealt);
  assert.deepEqual(
    [0, 1, 2].map((i) => run(practice('koyuki', 1, i)).events.length),
    [3, 10, 1]
  );
  const yuuka = run(practice('yuuka'), 50);
  assert.equal(yuuka.caster.shield, 141);
  assert.equal(run(yuuka, 145).caster.shield, 51);
  assert.equal(run(yuuka).caster.shield, 0);
  const kayoko = run(practice('kayoko'), 61);
  assert.ok(statuses(kayoko.battle, kayoko.units[1]).some((s) => s.label === '공포'));
  assert.deepEqual(
    ids.filter((k) => pixelSkill(k).rules.some((r) => r.steps.some((s) => s.basis === 'estimated'))),
    ['azusa', 'hifumi']
  );
});

test('Separate 32-frame basic and EX strips stay in bounds across all forms', () => {
  const media = (name) => readFileSync(new URL('../public/ex-pixel/' + name, import.meta.url));
  const motions = JSON.parse(media('motions.json'));
  assert.deepEqual(Object.keys(motions), ids);
  assert.equal(Object.values(motions).flat().length, 84);
  const special = [];
  for (const id of ids) {
    for (const entry of motions[id]) {
      const png = media('basic/' + entry.key + '.png');
      assert.equal(png.readUInt32BE(16), 88 * 32);
      assert.equal(png.readUInt32BE(20), 88 * 6);
      assert.ok(!media('actors/' + id + '.png').equals(png), id);
      const attack = attackClock(entry);
      assert.equal(attack.keys.length, 32);
      assert.equal(attack.frame(0), 0);
      assert.equal(attack.frame(attack.total), 31);
      assert.ok(
        attack.keys.every((v, i) => i === 0 || v > attack.keys[i - 1]),
        entry.key
      );
      assert.equal(entry.weights.length, entry.shots.length);
      if (!entry.timing) special.push(id);
      for (const t of entry.shots) assert.equal(entry.samples[attack.frame(attack.start + t)], t, id);
      const scene = motionScene(id, entry);
      let prev = 0;
      for (let f = 0; f < scene.last; f++) {
        const frame = exFrame(f / 2, scene.exLength);
        assert.ok(frame >= prev && frame <= 31, id);
        prev = frame;
      }
      assert.equal(prev, 31);
    }
  }
  assert.deepEqual(special, ['kotama', 'saki', 'shimiko']);
  assert.equal(attackClock(motions.hoshino[0]).releases.length, 1);
  assert.equal(attackClock(motions.yuuka[0]).releases.length, 3);
  assert.equal(attackClock(motions.hina[0]).releases.length, 7);
  assert.equal(motions.shun.length, 2);
  assert.equal(motions.tsurugi.length, 2);
  assert.equal(motions.toki_armed[0].shots.length, 7);
});

test('Yuuka uses every full-body cell from each view, preserving firing and shield timing', () => {
  const media = (name) => readFileSync(new URL('../public/ex-pixel/' + name, import.meta.url));
  const entry = JSON.parse(media('motions.json')).yuuka[0];
  const scene = motionScene('yuuka', entry);
  assert.equal(scene.attack.total, wholeClips.yuuka.attack);
  assert.deepEqual(scene.attack.releases, [19, 22, 26]);
  assert.equal(scene.exLength, wholeClips.yuuka.ex);
  const cells = new Set();
  for (const [clip, count] of Object.entries(wholeClips.yuuka)) {
    if (clip !== 'ex') assert.equal(motionScene('yuuka', entry, clip).attack.total, count);
    for (let face = 0; face < 6; face++) {
      const data = media(wholeFrame('yuuka', clip, 0, face).name);
      assert.equal(data.toString('ascii', 8, 16), 'WEBPVP8L');
      const size = data.readUInt32LE(21);
      assert.equal((size & 16383) + 1, 2560);
      assert.equal(((size >>> 14) & 16383) + 1, Math.ceil(count / 10) * 256);
      for (let i = 0; i < count; i++) {
        const { name, index, x, y } = wholeFrame('yuuka', clip, i + 0.5, face);
        assert.equal(index, i);
        assert.ok(x + 256 <= 2560 && y + 256 <= Math.ceil(count / 10) * 256);
        cells.add([name, x, y].join());
      }
      assert.equal(wholeFrame('yuuka', clip, count, face).index, count - 1);
    }
  }
  assert.equal(cells.size, 1188);
  const s = practice('yuuka');
  const release = s.caster.skill.rules[s.variant].steps[0].atTick;
  const frame = (tick) => wholeBattleFrame('yuuka', 1, tick, release, scene.exTimes[0]);
  assert.equal(frame(release).index, 42);
  assert.ok(frame(release - 1).index < 42);
  assert.match(frame(59).name, /idle-1/);
  assert.equal(frame(59).index, 0);
});
