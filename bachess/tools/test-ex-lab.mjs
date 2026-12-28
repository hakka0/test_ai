import test from 'node:test';
import assert from 'node:assert/strict';
import { CW, CH, UNIT_BY_KEY } from '../public/js/data.js';
import { training, drills } from '../public/js/ex-lab-battle.js';
import { project, world } from '../public/js/ex-lab-stage.js';
import { exPlans } from '../public/js/ex-plans.js';
import { rows, frames } from '../public/js/ex-atlas.js';
import { statuses, rangeColor, teamRangeColors } from '../public/js/ex-effects.js';
import { withinRuleArea } from '../public/js/rule-area.js';
import { Battle } from '../public/js/sim.js';

function run(scene, until = scene.last) {
  while (scene.frame < until) scene.step();
  return scene;
}

test('PC drills replay the roster rules with matching warning and impact geometry', () => {
  for (const key of Object.keys(drills)) {
    const scene = run(training(key));
    assert.equal(scene.caster.skill, UNIT_BY_KEY[key].skill);
    const warnings = scene.visuals.filter((v) => v.warning && !v.field);
    const impacts = scene.visuals.filter((v) => !v.warning && !v.immediate && !v.pulse);
    assert.ok(scene.events.length, key);
    assert.ok(warnings.length || scene.visuals.some((v) => v.immediate && v.start === 1), key);
    assert.equal(warnings.length, impacts.length);
    warnings.forEach((v, i) => {
      assert.equal(impacts[i].area, v.area);
      assert.equal(impacts[i].start - v.start, Math.ceil(60 * v.max - 1e-8));
    });
    for (const unit of scene.units) {
      const p = project(unit.x, unit.y);
      const q = world(p.x, p.y);
      assert.ok(Math.hypot(q.x - unit.x, q.y - unit.y) < 1e-6);
    }
  }
});

test('Hibiki resolves each circle just once, including overlaps and moving targets', () => {
  const scene = run(training('hibiki'));
  assert.deepEqual(scene.events, [28, 34, 40, 46, 52]);
  assert.equal(scene.log.length, 6);
  for (const u of scene.units.slice(1)) {
    const expected = scene.visuals.filter((v) => v.warning && withinRuleArea(v.area, u)).length;
    assert.equal(scene.log.filter((e) => e.unit === u).length, expected);
  }
  const moving = run(training('hibiki'), 28);
  const target = moving.units[2];
  assert.equal(moving.log.filter((e) => e.unit === target).length, 1);
  target.x = CW;
  target.y = CH;
  run(moving);
  assert.equal(moving.log.filter((e) => e.unit === target).length, 1);
});

test('Aru detonates at the first impact position after the target leaves', () => {
  const s = run(training('aru'), 15);
  assert.equal(s.log.length, 1);
  const first = s.log[0].unit;
  const circle = s.visuals.at(-1).area;
  assert.equal(circle.x, first.x);
  first.x = CW;
  run(s);
  assert.deepEqual(s.events, [15, 32]);
  assert.equal(s.log.length, 4);
  assert.ok(s.log.slice(1).every((e) => e.unit !== first && withinRuleArea(circle, e.unit)));
});

test('Aris beam pierces three targets and respects attack reduction and star level', () => {
  const normal = run(training('alice'));
  assert.equal(normal.log.length, 3);
  assert.ok(normal.log.every((e) => withinRuleArea(normal.visuals[0].area, e.unit)));
  const reduced = run(training('alice', 1, undefined, true), 60);
  assert.equal(reduced.caster.damageDealt, normal.caster.damageDealt * 0.75);
  assert.equal(statuses(reduced.battle, reduced.caster)[0].good, false);
  run(reduced);
  assert.deepEqual(statuses(reduced.battle, reduced.caster), []);
  assert.ok(run(training('alice', 3)).caster.damageDealt > normal.caster.damageDealt);
});

test('Yuuka absorbs two hits and expires or breaks with spill damage', () => {
  const s = run(training('yuuka'), 133);
  assert.equal(s.caster.shield, 51);
  assert.equal(s.caster.hp, s.caster.maxHp);
  assert.equal(statuses(s.battle, s.caster)[0].label, '보호막 51');
  run(s);
  assert.deepEqual(statuses(s.battle, s.caster), []);
  const broken = run(training('yuuka', 1, undefined, false, true), 171);
  assert.equal(broken.caster.shield, 0);
  assert.equal(broken.caster.hp, broken.caster.maxHp - 30);
});

test('Serina tracks the lowest health ratio and heals just that ally', () => {
  const s = run(training('serina'));
  assert.equal(s.log.length, 1);
  assert.equal(s.log[0].amount, 154);
  assert.deepEqual(
    s.units.slice(-3).map((u) => u.hp),
    [780, 384, 510]
  );
});

test('a replacement rule on the same student retains its own timing and visual layers', () => {
  const { units, caster } = training('hibiki');
  caster.skill = structuredClone(caster.skill);
  const step = caster.skill.rules[0].steps[0];
  step.delay = 0.2;
  const battle = new Battle(units);
  battle.step(1 / 60);
  const warnings = battle.events.filter((e) => e.type === 'ruleVisual');
  assert.equal(warnings.length, 1);
  assert.equal(warnings[0].ex, undefined);
  assert.equal(warnings[0].previewFor, 0.2);
  assert.equal(warnings[0].area.shape, 'cluster');
});

test('all walking and shooting plans resolve and replay the same hit list at each grade', () => {
  assert.equal(Object.keys(exPlans).length, 105);
  assert.equal(Object.keys(drills).length, 107);
  assert.equal(rows.length * frames, 192);
  for (const [key, plan] of Object.entries(exPlans)) {
    assert.ok(rows.includes(plan.fx), key);
    assert.match(plan.color, /^#[a-f0-9]{6}$/);
    assert.ok(plan.seconds > 0 || key === 'shimiko');
    for (const star of [1, 2, 3]) {
      const s = run(training(key, star));
      assert.ok(
        s.units.every((u) => Number.isFinite(u.hp)),
        key
      );
      assert.ok(
        s.visuals.some((v) => v.selected?.length && !v.warning),
        key
      );
      assert.ok(
        s.visuals.every((v) => Number.isFinite(v.max) && v.max > 0),
        key
      );
      assert.deepEqual(run(training(key, star)).events, s.events, key);
    }
  }
});

test('team preview is driven by the caster, without recolouring support and personal effects', () => {
  const v = run(training('hina'), 1).visuals[0];
  assert.equal(rangeColor(v), exPlans.hina.color);
  assert.equal(rangeColor(v, teamRangeColors), teamRangeColors[0]);
  v.source.team = 1;
  assert.equal(rangeColor(v, teamRangeColors), teamRangeColors[1]);
  assert.equal(rangeColor({ ...v, team: 'ally' }, teamRangeColors), exPlans.hina.color);
});

test('real chained, simultaneous and periodic effects stay attached to their actual recipients', () => {
  const midori = run(training('midori'));
  assert.equal(midori.visuals[0].selected.length, 5);
  assert.deepEqual(midori.visuals[1].selected, midori.visuals[0].selected);
  assert.ok(midori.visuals.some((v) => v.pulse));
  const koharu = run(training('koharu'));
  assert.ok(koharu.log.some((e) => e.name === '피해'));
  assert.ok(koharu.log.some((e) => e.name === '회복'));
  assert.equal(koharu.events.length, 1);
  const field = run(training('chise'));
  assert.ok(field.visuals.some((v) => v.field));
  assert.equal(field.visuals.filter((v) => v.pulse).length, 5);
  assert.deepEqual(run(training('shiroko')).events, [11, 21, 31, 41]);
  assert.deepEqual(run(training('toki')).events, [15, 29, 50]);
});
