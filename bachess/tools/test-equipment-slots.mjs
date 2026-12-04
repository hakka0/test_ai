import assert from 'node:assert/strict';
import test from 'node:test';
import { EQUIPMENT_SLOTS, UNITS } from '../public/js/data.js';
import { G, newGame, mkUnit, equip, buy } from '../public/js/state.js';
import { makePlayer, botPrep } from '../public/js/bots.js';

test('two complete items fill a student, while a component can finish an existing recipe', () => {
  newGame('pve');
  G.bench[0] = mkUnit(UNITS[0].key);
  G.inv = ['mag2', 'vest2', 'cell2'];
  assert.equal(equip(0, { where: 'bench', idx: 0 }), true);
  assert.equal(equip(0, { where: 'bench', idx: 0 }), true);
  assert.equal(equip(0, { where: 'bench', idx: 0 }), false);
  assert.deepEqual(G.bench[0].items, ['mag2', 'vest2']);
  assert.deepEqual(G.inv, ['cell2']);
  G.bench[0].items = ['mag', 'vest2'];
  G.inv = ['barrel'];
  assert.equal(equip(0, { where: 'bench', idx: 0 }), true);
  assert.equal(G.bench[0].items.length, EQUIPMENT_SLOTS);
  assert.deepEqual(G.bench[0].items, ['mag_barrel', 'vest2']);
});

test('student merging returns equipment beyond two to inventory', () => {
  newGame('pve');
  G.inv = [];
  const units = [0, 1, 2].map(() => mkUnit(UNITS[0].key));
  units.forEach((unit, index) => { unit.items = ['mag2', 'vest2']; G.bench[index] = unit; });
  G.bench[2] = null;
  G.shop[0] = UNITS[0].key;
  G.gold = 20;
  buy(0);
  const merged = [...G.bench, ...G.board].filter(Boolean);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].star, 2);
  assert.equal(merged[0].items.length, EQUIPMENT_SLOTS);
  assert.equal(G.inv.length, 2);
});

test('bots keep at most two equipment slots after buying and merging', () => {
  const bot = makePlayer(1, '검증 봇', true);
  for (let round = 1; round < 8; round++) {
    bot.gold += 80;
    bot.inv.push('mag2', 'vest2', 'cell2', 'mag', 'barrel');
    botPrep(bot, round);
    assert.ok(bot.units.every((unit) => unit.items.length <= EQUIPMENT_SLOTS));
  }
});
