import test from 'node:test';
import assert from 'node:assert/strict';
import { openSync, readSync, closeSync, readFileSync, readdirSync } from 'node:fs';
import { CH, CW, DEFAULT_UNITS, ROLES, SCHOOLS, UNITS, UNIT_BY_KEY, WEAPONS, baseStats, pcUnitsWith } from '../public/js/data.js';
import { PC_STUDENTS } from '../public/js/pc-students.js';
import { Battle, buildTeamBattlers } from '../public/js/sim.js';
import { G, newGame, combatReport } from '../public/js/state.js';
import { validateSkillRules } from '../public/js/rule-schema.js';
import { ruleAreaHits, ruleAreaOutlines, withinRuleArea } from '../public/js/rule-area.js';
import { portraitURL, unitSheetURL } from '../public/js/sprites.js';

const studentArtRoot = new URL('../public/units/students/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('../../docs/unit-art/expansion-students.json', import.meta.url), 'utf8'));

function pngSize(url) {
  const fd = openSync(url, 'r');
  const header = Buffer.alloc(24);
  try { assert.equal(readSync(fd, header), 24, url.pathname); }
  finally { closeSync(fd); }
  assert.equal(header.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', url.pathname);
  return [header.readUInt32BE(16), header.readUInt32BE(20)];
}

test('all 144 source identities, local PNG mappings, and skill rules are valid', () => {
  assert.equal(manifest.length, 124);
  assert.equal(DEFAULT_UNITS.length, 144);
  assert.equal(new Set(DEFAULT_UNITS.map((unit) => unit.key)).size, 144);
  assert.equal(new Set(DEFAULT_UNITS.map((unit) => unit.studentId)).size, 144);
  const byId = new Map(DEFAULT_UNITS.map((unit) => [unit.studentId, unit]));
  for (const { id, studentId, name, nameKo, sheet, icon } of manifest) {
    const unit = byId.get(studentId);
    assert.deepEqual([unit.expansionArt, unit.nameEn, unit.name], [id, name, nameKo]);
    assert.equal(unitSheetURL(unit).href, new URL(sheet, studentArtRoot).href);
    assert.equal(portraitURL(unit), new URL(icon, studentArtRoot).href);
    assert.deepEqual(pngSize(unitSheetURL(unit)), [1536, 1024]);
    assert.deepEqual(pngSize(new URL(portraitURL(unit))), [512, 512]);
  }
  const files = DEFAULT_UNITS.map((unit) => `${unit.expansionArt ?? unit.imageKey}.png`).sort();
  for (const folder of ['sheets/', 'icons/']) {
    assert.deepEqual(readdirSync(new URL(folder, studentArtRoot)).filter((name) => name.endsWith('.png')).sort(), files);
  }
  assert.equal(UNIT_BY_KEY.serika.expansionArt, 'serika');
  assert.equal(UNIT_BY_KEY.izuna.imageKey, 'izuna');
  assert.equal(UNIT_BY_KEY.hasumi.expansionArt, 'hasumi');
  assert.equal(UNIT_BY_KEY.wakamo.imageKey, 'wakamo');
  for (const unit of DEFAULT_UNITS) {
    assert.ok(SCHOOLS[unit.school] && ROLES[unit.role] && WEAPONS[unit.weapon], unit.key);
    assert.ok(unit.skill.name, unit.key);
    assert.equal(unit.skill.type, 'rules', unit.key);
    validateSkillRules(unit.skill.rules, unit.skill.mana[1]);
  }
});

test('the unedited PC roster uses the referenced Korean EX titles', () => {
  const examples = {
    ako: '정찰의 결과입니다.', aru: '하드보일드 샷', chihiro: '오버라이드',
    kei: '지금, 여기에 있는 나', mika: 'Kyrie Eleison', shiroko: '드론 소환: 화력 지원',
    toki: '<시스템: 아비 에슈흐>', wakamo: '진홍빛 꽃점',
  };
  assert.equal(new Set(DEFAULT_UNITS.map((unit) => unit.skill.name)).size, 144);
  for (const [key, title] of Object.entries(examples)) assert.equal(UNIT_BY_KEY[key].skill.name, title);
});

test('weapon-group ratios are retained within stat rounding and the roster enters the shop', () => {
  const groups = new Map();
  for (const row of PC_STUDENTS) {
    const unit = UNIT_BY_KEY[row.key];
    const stats = baseStats(unit, 1);
    assert.equal(stats.range, WEAPONS[unit.weapon].range);
    assert.equal(stats.as, WEAPONS[unit.weapon].as);
    assert.equal(stats.def, Math.round(row.sourceStats[2] * 0.04) / 100);
    const group = groups.get(unit.weapon);
    if (!group) {
      groups.set(unit.weapon, { hp: stats.hp / row.sourceStats[0], atk: stats.atk / row.sourceStats[1] });
    } else {
      // Each rounding operation may introduce half of its display unit.
      assert.ok(Math.abs(stats.hp - group.hp * row.sourceStats[0]) < 2, unit.key);
      assert.ok(Math.abs(stats.atk - group.atk * row.sourceStats[1]) < 0.25, unit.key);
    }
  }
  assert.equal(groups.size, 11);
  newGame();
  assert.equal(Object.keys(G.pool).length, UNITS.length);
  assert.equal(G.shop.filter(Boolean).length, 5);
});

test('recognizable historical patches stay with the student that the editor displayed', () => {
  const edits = { serika: { name: '이즈나', school: 'abydos', weapon: 'SMG', stats: { hp: 999 } } };
  const mapped = pcUnitsWith(edits);
  assert.equal(mapped.find((unit) => unit.key === 'izuna').stats.hp, 999);
  assert.equal(mapped.find((unit) => unit.key === 'serika').name, '세리카');
});

function fighter(key, team, x, y) {
  const def = UNIT_BY_KEY[key];
  const [unit] = buildTeamBattlers([{ def, star: 1, items: [], col: 0, row: 0, uid: x * 10 + y }], team);
  return Object.assign(unit, { x: x * CW, y: y * CH, atkCd: 100, range: 20 });
}

function advance(battle, seconds) {
  for (let i = 0; i < Math.round(seconds * 60) && !battle.over; i++) battle.step(1 / 60);
}

test('adapted attacks preserve primary splash, ally healing, and damage accumulation', () => {
  const attacker = fighter('aru', 0, 1, 4);
  const target = fighter('yuuka', 1, 4, 4);
  const neighbor = fighter('serika', 1, 4, 5);
  const battle = new Battle([attacker, target, neighbor]);
  attacker.mana = attacker.manaMax;
  advance(battle, 0.26);
  assert.ok(target.hp < target.maxHp);
  assert.equal(neighbor.hp, neighbor.maxHp);
  advance(battle, 0.32);
  assert.ok(neighbor.hp < neighbor.maxHp);

  const marked = fighter('yuuka', 1, 4, 4);
  const wakamo = fighter('wakamo', 0, 1, 4);
  const second = new Battle([wakamo, marked]);
  wakamo.mana = wakamo.manaMax;
  advance(second, 0.3);
  second.hurt(wakamo, marked, 100);
  const before = marked.hp;
  advance(second, 3.8);
  assert.equal(marked.hp, before);
  advance(second, 0.5);
  assert.ok(marked.hp < before);

  const koharu = fighter('koharu', 0, 2, 4);
  const ally = fighter('yuuka', 0, 4, 5);
  const foe = fighter('serika', 1, 4, 4);
  const third = new Battle([koharu, ally, foe]);
  ally.hp -= 120;
  const injured = ally.hp;
  koharu.mana = koharu.manaMax;
  advance(third, 1);
  assert.ok(ally.hp > injured && foe.hp < foe.maxHp);
});

test('armor-gated stun and guaranteed critical hits apply to the real battle targets', () => {
  for (const [key, armor] of [['yuuka', 'heavy'], ['serika', 'light']]) {
    const caster = fighter('chihiro', 0, 1, 4);
    const target = fighter(key, 1, 3, 4);
    const battle = new Battle([caster, target]);
    assert.equal(target.def.armor, armor);
    caster.mana = caster.manaMax;
    advance(battle, 0.4);
    assert.ok(target.hp < target.maxHp);
    assert.equal(target.stunT > 0, armor === 'heavy');
  }
  const saori = fighter('saori', 0, 1, 4);
  const foe = fighter('yuuka', 1, 3, 4);
  const duel = new Battle([saori, foe]);
  saori.mana = saori.manaMax;
  advance(duel, 0.5);
  assert.ok(duel.events.some((event) => event.type === 'hit' && event.u === foe && event.crit && event.skill));
});

test('aura buffs end on leaving the area and a ground effect damages late entrants', () => {
  const kei = fighter('kei', 0, 1, 4);
  const ally = fighter('alice', 0, 2, 4);
  const foe = fighter('yuuka', 1, 4, 4);
  const battle = new Battle([kei, ally, foe]);
  const attack = battle.effAtk(ally);
  kei.mana = kei.manaMax;
  advance(battle, 0.6);
  assert.ok(battle.effAtk(ally) > attack);
  assert.ok(battle.skillModifier(ally, 'mysticDamage') > 1);
  ally.x = 7 * CW;
  assert.equal(battle.effAtk(ally), attack);

  const chise = fighter('chise', 0, 1, 4);
  const first = fighter('yuuka', 1, 4, 4);
  const late = fighter('serika', 1, 6, 6);
  const waves = new Battle([chise, first, late]);
  chise.mana = chise.manaMax;
  advance(waves, 0.65);
  assert.equal(first.hp, first.maxHp);
  late.x = 4 * CW;
  late.y = 4.6 * CH;
  advance(waves, 1);
  assert.ok(first.hp < first.maxHp && late.hp < late.maxHp);
});

test('cross and overlapping circle geometry match the generated warning outlines', () => {
  const cross = { x: 3 * CW, y: 3 * CH, heading: 0, shape: 'cross', length: 6, width: 1 };
  assert.equal(withinRuleArea(cross, { x: 5 * CW, y: 3 * CH }), true);
  assert.equal(withinRuleArea(cross, { x: 3 * CW, y: 5 * CH }), true);
  assert.equal(withinRuleArea(cross, { x: 4 * CW, y: 4 * CH }), false);
  assert.equal(ruleAreaOutlines(cross)[0].length, 12);
  const cluster = { ...cross, shape: 'cluster', radius: 1, count: 5 };
  assert.equal(ruleAreaOutlines(cluster).length, 5);
  assert.equal(ruleAreaHits(cluster, { x: 3 * CW, y: 3.7 * CH }), 2);
});

test('Toki has a lower-cost transformation and returns to the default form after three EX shots', () => {
  const toki = fighter('toki', 0, 2, 4);
  const foe = fighter('yuuka', 1, 4, 4);
  foe.hp = foe.maxHp = 10_000;
  const battle = new Battle([toki, foe]);
  const attack = battle.effAtk(toki);
  toki.mana = 46;
  advance(battle, 0.5);
  assert.equal(toki.exCharges, 3);
  assert.ok(battle.effAtk(toki) > attack);
  toki.mana = 46;
  advance(battle, 2);
  assert.equal(toki.exCharges, 3);
  for (const remaining of [2, 1, 0]) {
    toki.mana = toki.manaMax;
    advance(battle, 2);
    assert.equal(toki.exCharges, remaining);
  }
  assert.equal(battle.effAtk(toki), attack);
});

test('all default students have a working EX cast in a representative formation', () => {
  for (const def of DEFAULT_UNITS) {
    const caster = fighter(def.key, 0, 2, 4);
    const allies = ['kei', 'maki', 'noa'].filter((key) => key !== def.key)
      .map((key, i) => fighter(key, 0, 2.2 + i * 0.25, 4.6));
    const enemies = ['yuuka', 'aru', 'serika'].map((key, i) => fighter(key, 1, 3.25 + i * 0.2, 4.1 + i * 0.2));
    for (const ally of allies) ally.hp *= 0.5;
    for (const unit of [caster, ...allies, ...enemies]) {
      unit.speed = 0;
      unit.atkCd = 100;
    }
    const battle = new Battle([caster, ...allies, ...enemies]);
    caster.mana = caster.manaMax;
    advance(battle, 3);
    assert.ok(battle.events.some((event) => event.type === 'cast' && event.u === caster && event.name === def.skill.name), def.key);
    assert.ok(battle.events.some((event) => event.type === 'ruleVisual'), def.key);
    assert.ok(battle.units.every((unit) => Number.isFinite(unit.hp)), def.key);
  }
});

test('a temporary decoy attracts enemy fire without counting in the roster or round tally', () => {
  const owner = fighter('hifumi', 0, 1, 4);
  const enemy = fighter('serika', 1, 3, 4);
  const battle = new Battle([owner, enemy]);
  owner.mana = owner.manaMax;
  advance(battle, 1);
  const device = battle.units.find((unit) => unit.deviceOwner === owner);
  assert.equal(device?.def.device, 'decoy');
  assert.equal(battle.pickTarget(enemy), device);
  assert.equal(combatReport(battle).length, 1);
  battle.kill(owner, enemy);
  advance(battle, 0.1);
  assert.equal(battle.over, true);
  assert.equal(battle.survivors.player, 0);
});
