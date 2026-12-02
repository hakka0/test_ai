import test from 'node:test';
import assert from 'node:assert/strict';
import { openSync, readSync, closeSync, readFileSync, readdirSync } from 'node:fs';
import { CH, CW, DEFAULT_UNITS, ROLES, SCHOOLS, UNITS, UNIT_BY_KEY, WEAPONS, baseStats, pcUnitsWith, skillDesc } from '../public/js/data.js';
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

test('all built-in EX rules use board conditions and native stats or status effects', () => {
  const stats = new Set(['attack', 'defense', 'crit', 'critDamage', 'range', 'speed']);
  const conditions = new Set(['areaTargets', 'selfHp', 'targetHp', 'roll']);
  const effects = new Set(['damage', 'healthDamage', 'heal', 'periodic', 'healOnHit', 'strain',
    'adjust', 'aura', 'control', 'taunt', 'stun', 'cleanse', 'focus', 'mark', 'shield']);
  for (const unit of DEFAULT_UNITS) {
    assert.ok(!Object.hasOwn(unit, 'armor') && !Object.hasOwn(unit, 'damageType'), unit.key);
    for (const rule of unit.skill.rules) {
      assert.equal(rule.trigger, 'manaFull', unit.key);
      assert.equal(rule.fullManaCost, 0, unit.key);
      assert.ok(rule.conditions.every((condition) => conditions.has(condition.kind)), unit.key);
      for (const effect of rule.steps.flatMap((step) => step.effects)) {
        assert.ok(effects.has(effect.kind), `${unit.key}: ${effect.kind}`);
        if ('stat' in effect) assert.ok(stats.has(effect.stat), `${unit.key}: ${effect.stat}`);
        for (const field of ['armor', 'size', 'element', 'pierce', 'charged']) {
          assert.ok(!Object.hasOwn(effect, field), `${unit.key}: ${field}`);
        }
      }
    }
  }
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

test('saved editor rules load with their original-attribute bonuses converted', () => {
  const skill = structuredClone(UNIT_BY_KEY.kei.skill);
  skill.rules[0].steps[0].effects = [
    { kind: 'aura', stat: 'mysticDamage', percent: 44, duration: 10.5 },
    { kind: 'adjust', stat: 'poisonTaken', percent: 33, duration: 6.3 },
  ];
  const [saved] = pcUnitsWith({ kei: { skill } }).filter((unit) => unit.key === 'kei');
  const effects = saved.skill.rules[0].steps[0].effects;
  assert.deepEqual(effects.map(({ stat, percent }) => [stat, percent]), [['attack', 44], ['defense', -33]]);
  assert.equal(skill.rules[0].steps[0].effects[0].stat, 'mysticDamage');
  validateSkillRules(skill.rules, skill.mana[1]);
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

test('stun and defense reduction apply to any enemy and forced critical hits remain', () => {
  for (const key of ['yuuka', 'serika']) {
    const caster = fighter('chihiro', 0, 1, 4);
    const target = fighter(key, 1, 3, 4);
    const battle = new Battle([caster, target]);
    caster.mana = caster.manaMax;
    advance(battle, 0.4);
    assert.ok(target.hp < target.maxHp);
    assert.ok(target.stunT > 0);
  }
  const nagisa = fighter('nagisa', 0, 1, 4);
  const enemies = [fighter('yuuka', 1, 3, 4), fighter('serika', 1, 3, 5)];
  const shelling = new Battle([nagisa, ...enemies]);
  nagisa.mana = nagisa.manaMax;
  advance(shelling, 0.55);
  for (const enemy of enemies) {
    assert.ok(enemy.hp < enemy.maxHp);
    assert.equal(shelling.skillModifier(enemy, 'defense'), 0.69);
  }
  const saori = fighter('saori', 0, 1, 4);
  const foe = fighter('yuuka', 1, 3, 4);
  const duel = new Battle([saori, foe]);
  saori.mana = saori.manaMax;
  advance(duel, 0.5);
  assert.ok(duel.events.some((event) => event.type === 'hit' && event.u === foe && event.crit && event.skill));
});

test('attack buffs apply to any ally inside the area and ground damage affects late entrants', () => {
  const kei = fighter('kei', 0, 1, 4);
  const ally = fighter('alice', 0, 2, 4);
  const secondAlly = fighter('aru', 0, 2, 5);
  const foe = fighter('yuuka', 1, 4, 4);
  const battle = new Battle([kei, ally, secondAlly, foe]);
  kei.mana = kei.manaMax;
  advance(battle, 0.6);
  assert.equal(battle.skillModifier(ally, 'attack'), 1.27);
  assert.equal(battle.skillModifier(secondAlly, 'attack'), 1.27);
  ally.x = 7 * CW;
  assert.equal(battle.skillModifier(ally, 'attack'), 1);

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

test('Toki fires all three beam pulses for one full-mana cast and gains temporary attack', () => {
  const toki = fighter('toki', 0, 2, 4);
  const foe = fighter('yuuka', 1, 4, 4);
  foe.hp = foe.maxHp = 10_000;
  const battle = new Battle([toki, foe]);
  const attack = battle.effAtk(toki);
  toki.mana = toki.manaMax;
  advance(battle, 1);
  assert.equal(battle.events.filter((event) => event.type === 'cast').length, 1);
  assert.equal(battle.events.filter((event) => event.type === 'hit' && event.u === foe && event.skill).length, 3);
  assert.ok(battle.effAtk(toki) > attack);
  advance(battle, 7);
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

test('Hifumi directly taunts nearby enemies and gains defense with no deployed decoy', () => {
  const owner = fighter('hifumi', 0, 1, 4);
  const enemy = fighter('serika', 1, 3, 4);
  const other = fighter('aru', 0, 3, 4.8);
  const battle = new Battle([owner, enemy, other]);
  assert.equal(battle.pickTarget(enemy), other);
  owner.mana = owner.manaMax;
  advance(battle, 1);
  assert.equal(battle.units.length, 3);
  assert.equal(battle.pickTarget(enemy), owner);
  assert.equal(battle.skillModifier(owner, 'defense'), 1.24);
  assert.equal(combatReport(battle).length, 2);
});

test('Yuuka absorbs damage with a self-only shield and Seia still grants attack speed', () => {
  const tank = fighter('yuuka', 0, 2, 4);
  const sei = fighter('seia', 0, 1, 4);
  const enemy = fighter('aru', 1, 4, 4);
  const battle = new Battle([tank, sei, enemy]);
  tank.mana = tank.manaMax;
  sei.mana = sei.manaMax;
  advance(battle, 0.5);
  assert.equal(battle.skillModifier(tank, 'defense'), 1);
  assert.ok(battle.skillModifier(tank, 'speed') > 1);
  assert.equal(tank.shield, 141);
  assert.equal(sei.shield, 0);
  assert.equal(tank.manaDiscount, undefined);
  assert.match(skillDesc(tank.def), /보호막 141 \(6\.3초\)/);
  tank.defense = 0;
  const before = tank.hp;
  battle.hurt(enemy, tank, 100);
  assert.equal(tank.shield, 41);
  assert.equal(tank.hp, before);
  battle.hurt(enemy, tank, 70);
  assert.equal(tank.shield, 0);
  assert.equal(tank.hp, before - 29);
});

test('overlapping PC shields absorb once and expire on their own timers', () => {
  const unit = fighter('yuuka', 0, 2, 4);
  const foe = fighter('aru', 1, 4, 4);
  const fight = new Battle([unit, foe]);
  unit.defense = 0;
  fight.addShield(unit, 60, 3);
  fight.addShield(unit, 120, 1);
  assert.equal(unit.shield, 120);
  fight.hurt(foe, unit, 30);
  assert.equal(unit.shield, 90);
  advance(fight, 1.1);
  assert.equal(unit.shield, 30);
  advance(fight, 2);
  assert.equal(unit.shield, 0);
  assert.equal(unit.hp, unit.maxHp);
});

test('fever reduces each existing shield without extending its timer', () => {
  const unit = fighter('yuuka', 0, 2, 4);
  const foe = fighter('aru', 1, 4, 4);
  const battle = new Battle([unit, foe]);
  advance(battle, 19.5);
  battle.addShield(unit, 60, 3);
  battle.addShield(unit, 120, 1);
  advance(battle, 0.6);
  assert.equal(unit.shield, 60);
  advance(battle, 0.5);
  assert.equal(unit.shield, 30);
});

test('Kaede shields the whole area, Kotori caps it at four allies, and Mari cleanses one ally', () => {
  for (const [key, max, amount] of [['kaede', 5, 130], ['kotori', 4, 129], ['mari', 1, 155]]) {
    const caster = fighter(key, 0, 1, 4);
    const allies = ['yuuka', 'aru', 'noa', 'hina'].map((name, i) =>
      fighter(name, 0, 1.8 + (i % 2) * 0.6, 3.6 + Math.floor(i / 2) * 0.7));
    const [injured] = allies;
    injured.hp /= 2;
    injured.stunT = 5;
    const distant = fighter('serika', 0, 6, 6);
    const enemy = fighter('maki', 1, 3.1, 4.6);
    const battle = new Battle([caster, ...allies, distant, enemy]);
    caster.mana = caster.manaMax;
    advance(battle, 0.8);
    assert.equal([caster, ...allies].filter((ally) => ally.shield === amount).length, max, key);
    assert.equal(injured.shield, amount);
    assert.equal(distant.shield, 0);
    assert.equal(enemy.shield, 0);
    assert.equal(injured.stunT === 0, key === 'mari');
  }
});

test('Kurumi replenishes her tactical shield and heals based on the amount left at expiration', () => {
  const defender = fighter('kurumi', 0, 2, 4);
  const supporter = fighter('mari', 0, 1, 4);
  const foe = fighter('aru', 1, 4, 4);
  const battle = new Battle([defender, supporter, foe]);
  defender.defense = 0;
  defender.hp -= 150;
  const before = defender.hp;
  defender.mana = defender.manaMax;
  advance(battle, 0.4);
  assert.equal(defender.shield, 140);
  assert.equal(battle.skillModifier(defender, 'defense'), 1.26);
  battle.hurt(foe, defender, 100);
  assert.equal(defender.shield, 40);
  supporter.mana = supporter.manaMax;
  advance(battle, 0.4);
  assert.equal(defender.shield, 102);
  advance(battle, 4);
  assert.equal(defender.shield, 0);
  assert.equal(battle.skillModifier(defender, 'defense'), 1);
  assert.equal(defender.hp, before + 51);

  defender.mana = defender.manaMax;
  advance(battle, 0.4);
  assert.equal(defender.shield, 140);
  battle.hurt(foe, defender, 160);
  const broken = defender.hp;
  assert.equal(defender.shield, 0);
  assert.equal(battle.skillModifier(defender, 'defense'), 1);
  advance(battle, 4.5);
  assert.equal(defender.hp, broken);
});
