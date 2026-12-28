// Run the actual PC battle clock with stationary practice targets. Only the
// selected EX can cast. Scrubbing rewinds by replaying the same 60 Hz steps.
import { DEFAULT_UNITS, CW, CH } from './data.js';
import { Battle, buildTeamBattlers } from './sim.js';
import { exVisual } from './ex-effects.js';

export const drills = {
  hibiki: {
    label: '미사일 폭격',
    detail: '미사일 5발이 0.1초 간격으로 착탄합니다. 각 폭발의 반경은 0.97칸입니다. 범위가 겹치면 중복 적중합니다.',
    targets: [
      [4, 3.6],
      [4, 2.65],
      [2.8, 3.35],
      [5.2, 3.35],
      [4, 1.55],
      [6.5, 2.1],
    ],
  },
  alice: {
    label: '직선 관통',
    detail: '충전 후 폭 1.6칸, 길이 10칸의 광선이 경로 위의 적을 모두 관통합니다.',
    targets: [
      [4, 4.3],
      [4.3, 2.9],
      [3.6, 1.5],
      [2, 3.2],
      [5.7, 2.2],
    ],
  },
  aru: {
    label: '저격 · 폭발',
    detail: '가까운 적 한 명을 저격하고 0.28초 뒤 그 위치에서 반경 1.29칸이 폭발합니다.',
    targets: [
      [4, 3.8],
      [3, 3.3],
      [5.1, 3.3],
      [4, 2.6],
      [2.3, 1.6],
      [5.8, 1.6],
    ],
  },
  yuuka: {
    label: '자기 보호막',
    detail: '자신에게 6.3초 동안 보호막을 부여합니다. 시험탄으로 흡수와 파괴를 확인하세요.',
    targets: [
      [2, 1.6],
      [4, 1.2],
      [6, 1.6],
    ],
  },
  serina: {
    label: '단일 회복',
    detail: '체력 비율이 가장 낮은 아군 한 명에게 구급상자가 떨어집니다. 초과 회복은 제외합니다.',
    targets: [
      [2, 1.35],
      [4, 1.35],
      [6, 1.35],
    ],
    allies: [
      [2, 3.65],
      [4, 4.05],
      [6, 3.65],
    ],
  },
};

export function formation(key) {
  const { targets, allies = [] } = drills[key];
  return [key === 'yuuka' ? [4, 4.7] : [4, 6.25], ...targets, ...allies].map(([x, y]) => ({ x: x * CW, y: y * CH }));
}

export function training(key, star = 1, points = formation(key), debuff = false, breakShield = false) {
  const def = DEFAULT_UNITS.find((u) => u.key === key);
  const units = points.map(({ x, y }, i) => {
    const team = i > 0 && i <= drills[key].targets.length ? 1 : 0;
    const [u] = buildTeamBattlers([{ def, star: i ? 1 : star, items: [], col: 0, row: 0, uid: i }], team);
    // No ordinary attacks or movement. Keep the real caster stats and rules.
    Object.assign(u, { x, y, atkCd: 100, range: 20, mana: i ? 0 : u.manaMax });
    if (i) {
      u.skill = { type: 'none' };
      u.maxHp = team ? 4000 : 1000;
      u.hp = team ? u.maxHp : [780, 230, 510][i - drills[key].targets.length - 1];
      u.defense = 0;
    }
    return u;
  });
  const caster = units[0],
    battle = new Battle(units);
  if (debuff) caster.buffs.push({ stat: 'attack', adjust: -0.25, t: 2.5 });
  const events = [],
    visuals = [],
    log = [];
  const last = key === 'yuuka' ? 444 : 156;
  const shots = key === 'yuuka' ? (breakShield ? [74, 132, 171] : [74, 132]) : [];
  let frame = 0;
  function step() {
    frame++;
    battle.step(1 / 60);
    if (shots.includes(frame)) {
      const before = caster.shield;
      battle.hurt(units[2], caster, (frame === 171 ? caster.shield + 30 : 45) / (1 - caster.defense));
      log.push({ name: '흡수', amount: Math.round(before - caster.shield), at: frame, unit: caster });
    }
    for (const ev of battle.events) {
      if (ev.type === 'ruleVisual' && ev.ex) {
        visuals.push({ ...exVisual(ev), start: frame });
        if (ev.previewFor == null) events.push(frame);
      }
      if (ev.type === 'hit' && ev.dmg > 0)
        log.push({ name: '피해', amount: Math.round(ev.dmg), at: frame, unit: ev.u });
      if (ev.type === 'heal') log.push({ name: '회복', amount: ev.amt, at: frame, unit: ev.u });
      if (ev.type === 'shieldOn') log.push({ name: '보호막', amount: Math.round(ev.u.shield), at: frame, unit: ev.u });
    }
    battle.events.length = 0;
  }
  return {
    key,
    star,
    units,
    battle,
    caster,
    events,
    log,
    visuals,
    last,
    shots,
    step,
    get frame() {
      return frame;
    },
  };
}
