import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULT_UNITS, ITEMS, SCHOOLS, SYNERGIES, pcLoadoutWith, pcUnitsWith } from '../public/js/data.js';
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

test('deleted units stay out of the PC roster without discarding older edits', () => {
  const legacy = { name: '네루', school: 'gehenna', weapon: 'SMG', stats: { hp: 450 } };
  const edited = pcUnitsWith({ mutsuki: legacy });
  assert.equal(edited.find((unit) => unit.key === 'neru').stats.hp, 450);
  const removedSource = pcUnitsWith({ mutsuki: legacy, $deleted: ['mutsuki'] });
  assert.equal(removedSource.find((unit) => unit.key === 'neru').stats.hp, 450);
  assert.ok(!removedSource.some((unit) => unit.key === 'mutsuki'));
  const custom = { name: '연습 유닛' };
  assert.ok(!pcUnitsWith({ mutsuki: legacy, custom, $deleted: ['neru', 'custom'] })
    .some((unit) => unit.key === 'neru' || unit.key === 'custom'));
  assert.equal(pcUnitsWith({ $deleted: DEFAULT_UNITS.map((unit) => unit.key) }).length, 0);
});

test('deleted equipment and synergies are absent from the PC registries', () => {
  const items = Object.fromEntries(Object.values(ITEMS)
    .filter((item) => item.key === 'mag' || item.parts?.includes('mag')).map((item) => [item.key, null]));
  const loadout = pcLoadoutWith({ items, synergies: { millennium: null, sakugawa: null } });
  assert.ok(!loadout.items.mag && !loadout.rewards.includes('mag'));
  assert.ok(!loadout.components.mag && !loadout.recipes['mag+vest']);
  assert.ok(!loadout.synergies.millennium && !loadout.synergies.sakugawa);
  assert.ok(loadout.items.vest && loadout.synergies.trinity);
  assert.throws(() => pcLoadoutWith({ items: { mag: null }, synergies: {} }), /재료는 기본 장비/);
  const empty = pcLoadoutWith({
    items: Object.fromEntries(Object.keys(ITEMS).map((key) => [key, null])), synergies: {},
  });
  assert.deepEqual(empty.rewards, []);
  assert.deepEqual(empty.items, {});
});
