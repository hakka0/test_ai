import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_UNITS, SCHOOLS, SYNERGIES, pcLoadoutWith } from '../public/js/data.js';
import { calcSynergies } from '../public/js/sim.js';
import { synergyMatches } from '../public/js/loadout.js';

const recipe = { type: 'recipe', name: '조합 장비', stats: { hp: 200 }, parts: ['stock', 'mag'] };
const component = { type: 'component', name: '기본 장비', stats: { atkPct: 0.12, shield0: 90 }, glyph: 'plate', color: '#5588cc' };
const reward = { type: 'reward', name: '보상 장비', stats: { hp: 250 }, glyph: 'vest', color: '#77bb88' };
const coalition = {
  kind: 'students', name: '연합', color: '#7c66bb', teamWide: true, members: ['kei', 'aru'],
  tiers: [{ count: 1, stats: { hp: 100 } }, { count: 2, stats: { hp: 150, atkPct: 0.2 } }],
};

test('every PC school can reach each tier using distinct students', () => {
  for (const [key, school] of Object.entries(SCHOOLS)) {
    const students = DEFAULT_UNITS.filter((unit) => unit.school === key);
    const synergy = SYNERGIES[key];
    const highest = synergy.tiers.at(-1);
    assert.ok(students.length >= highest, school.name);
    const formation = students.slice(0, highest);
    assert.equal(calcSynergies([...formation, formation[0]]).counts[key], highest, school.name);
    assert.equal(calcSynergies(formation).active[key], synergy.tiers.length - 1, school.name);
  }
});

test('saved effects build equipment, recipes, rewards and a named student combination', () => {
  const loadout = pcLoadoutWith({ items: { stock: component, stock_mag: recipe, prize: reward }, synergies: { coalition } });
  assert.deepEqual(loadout.items.stock.stats, { atkPct: 0.12, shield0: 90 });
  assert.equal(loadout.recipes['stock+mag'], loadout.recipes['mag+stock']);
  assert.equal(loadout.recipes['stock+vest'], undefined);
  assert.ok(loadout.rewards.includes('prize') && loadout.rewards.includes('stock'));
  assert.ok(!loadout.rewards.includes('stock_mag'));
  assert.deepEqual(loadout.synergies.coalition.effects[1].stats, { hp: 150, atkPct: 0.2 });
  assert.ok(synergyMatches(loadout.synergies.coalition, DEFAULT_UNITS.find(({ key }) => key === 'kei')));
  assert.ok(!synergyMatches(loadout.synergies.coalition, DEFAULT_UNITS.find(({ key }) => key === 'yuuka')));
});

test('catalog validation rejects occupied recipes, unsupported effects and unreachable student tiers', () => {
  assert.throws(() => pcLoadoutWith({ items: { stock: component, a: recipe, b: recipe }, synergies: {} }), /이미 사용/);
  assert.throws(() => pcLoadoutWith({ items: { stock: { ...component, stats: { unsupported: 1 } } }, synergies: {} }), /지원하지/);
  assert.throws(() => pcLoadoutWith({ items: {}, synergies: { coalition: {
    ...coalition, members: ['kei'],
  } } }), /발동 인원/);
});
