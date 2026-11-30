import test from 'node:test';
import assert from 'node:assert/strict';
import { CH, CW, UNIT_BY_KEY } from '../public/js/data.js';
import { Battle, buildTeamBattlers } from '../public/js/sim.js';
import { distanceInCells, ruleAreaOutline, withinRuleArea } from '../public/js/rule-area.js';
import {
  newCondition, newEffect, newRule, newStep, RULE_PRESETS, validateSkillRules,
} from '../public/js/rule-schema.js';
import { ruleVisualDuration } from '../public/js/rule-visuals.js';

const tick = 1 / 60;
function fighter(skill, team, x, y) {
  const base = UNIT_BY_KEY.yuuka;
  const [unit] = buildTeamBattlers([{ def: skill ? { ...base, skill } : base, star: 1, items: [], col: 0, row: 0 }], team);
  return Object.assign(unit, { x: x * CW, y: y * CH, atkCd: 100, range: 20, mana: skill ? unit.manaMax : 0 });
}
function ruleSkill(rules) {
  return { type: 'rules', name: '검증 스킬', mana: [0, 100], rules: validateSkillRules(rules, 100) };
}
function advance(battle, frames) {
  for (let i = 0; i < frames; i++) battle.step(tick);
}

test('delayed circle uses the warning location and checks targets when it resolves', () => {
  const rule = structuredClone(RULE_PRESETS[0].value);
  const owner = fighter(ruleSkill([rule]), 0, 1, 4);
  const anchor = fighter(null, 1, 3, 4);
  const inside = fighter(null, 1, 4, 3);
  const leaving = fighter(null, 1, 4, 5);
  const entering = fighter(null, 1, 6, 4);
  const battle = new Battle([owner, anchor, inside, leaving, entering]);
  advance(battle, 1);

  const warning = battle.events.find((event) => event.type === 'ruleVisual');
  assert.equal(warning.previewFor, 0.6);
  assert.deepEqual([warning.area.x, warning.area.y], [3 * CW, 4 * CH]);
  assert.equal(ruleVisualDuration(warning.layers[0], warning.previewFor), 0.6);
  assert.equal(owner.mana, 0);
  assert.equal(battle.events.some((event) => event.type === 'hit'), false);

  anchor.x = 7 * CW;
  leaving.y = 7 * CH;
  entering.x = 4.2 * CW;
  advance(battle, 35);
  assert.equal(battle.events.some((event) => event.type === 'hit'), false);
  advance(battle, 1);

  const hit = battle.events.filter((event) => event.type === 'hit').map(({ u }) => u);
  assert.deepEqual(hit, [inside, entering]);
  const impact = battle.events.find((event) => event.type === 'ruleVisual' && event.previewFor === undefined);
  assert.strictEqual(impact.area, warning.area);
});

test('hit condition supports OR, one activation, and chained steps', () => {
  const emergency = structuredClone(RULE_PRESETS[1].value);
  emergency.match = 'any';
  emergency.conditions.unshift({ ...newCondition('elapsed'), seconds: 70 });
  emergency.steps.push({
    ...newStep(), delay: 0.1,
    target: { ...newStep().target, anchor: 'self', team: 'self' },
    effects: [{ ...newEffect('mana'), amount: 20 }],
  });
  const owner = fighter(ruleSkill([emergency]), 0, 1, 4);
  owner.mana = 0;
  const enemy = fighter(null, 1, 4, 4);
  const battle = new Battle([owner, enemy]);
  battle.hurt(enemy, owner, 1);
  advance(battle, 1);
  assert.equal(battle.events.filter((event) => event.type === 'cast').length, 0);

  owner.hp = owner.maxHp / 4;
  battle.hurt(enemy, owner, 1);
  advance(battle, 1);
  assert.ok(owner.shield > 0);
  const manaBefore = owner.mana;
  advance(battle, 5);
  assert.equal(owner.mana, manaBefore);
  advance(battle, 1);
  assert.equal(owner.mana, manaBefore + 20);

  advance(battle, 80);
  battle.hurt(enemy, owner, 1);
  advance(battle, 1);
  assert.equal(battle.events.filter((event) => event.type === 'cast').length, 1);
});

test('periodic rules retry on the next interval and respect cooldown and mana cost', () => {
  const rule = newRule();
  rule.trigger = 'interval';
  rule.interval = 0.2;
  rule.cooldown = 0.35;
  rule.manaCost = 10;
  rule.steps[0].target = { ...rule.steps[0].target, anchor: 'self', team: 'self' };
  rule.steps[0].effects = [newEffect('buff')];
  const owner = fighter(ruleSkill([rule]), 0, 1, 4);
  const enemy = fighter(null, 1, 4, 4);
  const battle = new Battle([owner, enemy]);
  owner.mana = 30;
  advance(battle, 12);
  assert.equal(owner.mana, 20);
  advance(battle, 12);
  assert.equal(owner.mana, 20);
  advance(battle, 12);
  assert.equal(owner.mana, 10);
});

test('start, basic attack, and kill signals use the appropriate center', () => {
  const start = structuredClone(RULE_PRESETS[2].value);
  const attack = newRule();
  attack.trigger = 'afterAttack';
  attack.steps[0].target.anchor = 'eventUnit';
  const kill = newRule();
  kill.trigger = 'onKill';
  kill.steps[0].target = { ...kill.steps[0].target, anchor: 'eventUnit', shape: 'circle', radius: 1 };
  const owner = fighter(ruleSkill([start, attack, kill]), 0, 1, 4);
  const original = fighter(null, 1, 3, 4);
  const nearby = fighter(null, 1, 3.8, 4);
  const battle = new Battle([owner, original, nearby]);
  advance(battle, 1);
  assert.equal(owner.buffs.length, 1);

  owner.target = original;
  battle.fire(owner);
  owner.target = nearby;
  advance(battle, 1);
  assert.equal(battle.events.find((event) => event.type === 'hit').u, original);

  battle.hurt(owner, original, 100000);
  const before = nearby.hp;
  advance(battle, 1);
  assert.ok(nearby.hp < before);
});

test('line and cone selection use board cells and the same projected outline', () => {
  const area = { x: 0, y: 0, heading: 0, length: 3, width: 2, angle: 90, shape: 'line' };
  assert.equal(distanceInCells(area, { x: 0, y: CH }), 1);
  assert.equal(withinRuleArea(area, { x: 3 * CW, y: CH }), true);
  assert.equal(withinRuleArea(area, { x: 2 * CW, y: CH + 1 }), false);
  assert.deepEqual(ruleAreaOutline(area)[2], { x: 3 * CW, y: CH });
  area.shape = 'cone';
  assert.equal(withinRuleArea(area, { x: CW, y: CH }), true);
  assert.equal(withinRuleArea(area, { x: CW, y: CH * 1.1 }), false);
  assert.equal(withinRuleArea(area, { x: -CW, y: 0 }), false);
});

test('invalid saved rules and visual settings fail before reaching combat', () => {
  const draft = newRule();
  draft.steps[0].impact[0].color = 'paint';
  assert.throws(() => validateSkillRules([draft], 100), /색상/);
  draft.steps[0].impact = [];
  draft.trigger = 'onDamaged';
  draft.manaCost = 110;
  assert.throws(() => validateSkillRules([draft], 100), /소모 마나/);
  assert.throws(() => validateSkillRules([], 100), /규칙/);
});
