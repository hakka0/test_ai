import { registerPracticeSteps } from './rule-combat.js';
import { pixelSkill } from './ex-pixel-rules.js';
import { pixelIndex } from './ex-pixel-index.js';
// Run the actual PC battle clock with stationary practice targets. Only the
// selected EX can cast. Scrubbing rewinds by replaying the same 60 Hz steps.
import { exPlans } from './ex-plans.js';
import { DEFAULT_UNITS, CW, CH, PC_MODE } from './data.js';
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

const geometry = {
  single: '단일',
  cone: '부채꼴',
  line: '직선',
  chain: '연쇄',
  cluster: '다중 원형',
  cross: '십자',
  circle: '원형',
};
const recipients = { ally: '아군', otherAlly: '다른 아군', enemy: '적군', self: '자신' };
const actionNames = {
  damage: '피해',
  healthDamage: '체력 비례 피해',
  heal: '회복',
  shield: '보호막',
  control: '제어',
  focus: '집중 공격',
  mark: '표식',
  cleanse: '정화',
  strain: '체력 소모',
  healOnHit: '피격 회복',
};
const stats = {
  attack: '공격력',
  speed: '공격속도',
  crit: '치명 확률',
  critDamage: '치명 피해',
  defense: '방어력',
  range: '사거리',
  hurt: '받는 피해',
  skill: '스킬 위력',
};
function effectLabel(e) {
  if (e.kind === 'periodic') return e.mode === 'damage' ? '지속 피해' : '지속 회복';
  if (e.kind === 'control') return { stun: '기절', provoke: '도발', confusion: '혼란', fear: '공포' }[e.mode];
  if (e.kind === 'adjust' || e.kind === 'aura') return (stats[e.stat] ?? e.stat) + (e.percent > 0 ? '↑' : '↓');
  return actionNames[e.kind] ?? e.kind;
}

function scenario(def) {
  const steps = def.skill.rules.at(-1).steps;
  const attack = steps.find((s) => s.target.team === 'enemy');
  const { target } = attack ?? steps[0];
  const { team, shape, angle, radius, count, length, width, limit } = target;
  const effects = steps.flatMap((s) => s.effects);
  const help = steps.some((s) => ['ally', 'otherAlly'].includes(s.target.team));
  const size = {
    single: '',
    circle: '반경 ' + radius + '칸',
    cone: angle + '° · ' + length + '칸',
    line: '폭 ' + width + '칸',
    cluster: count + '곳 · 반경 ' + radius + '칸',
    chain: '최대 ' + limit + '명',
    cross: length + '칸',
  }[shape];
  const phases = steps.filter((s) => s.target.team === team).length;
  const description = [
    recipients[team] + ' ' + geometry[shape],
    size,
    phases > 1 ? phases + '회' : '',
    [...new Set(effects.map(effectLabel))].join(' · '),
  ]
    .filter(Boolean)
    .join('   /   ');
  const close = target.search <= 2 || (target.anchor === 'self' && length <= 3);
  const y = close ? 4.65 : 3.85;
  const layouts = {
    line: [
      [4, y],
      [4.1, 2.65],
      [3.9, 1.25],
      [2, 3.45],
      [6, 2.1],
    ],
    cone: [
      [4, 4.7],
      [3.42, 3.55],
      [4.58, 3.55],
      [4, 1.75],
      [2, 2.35],
      [6, 2.35],
    ],
    chain: [
      [4, y],
      [2.8, y - 0.6],
      [2.25, y - 1.65],
      [4.1, y - 2],
      [5.55, y - 1.5],
    ],
    cross: [
      [4, y],
      [4, y - 1.55],
      [2.6, y],
      [5.4, y],
      [2.5, 2.25],
      [5.5, 2.25],
    ],
    single: [
      [4, y],
      [2.4, 2.2],
      [5.6, 2.2],
    ],
  };
  const targets = attack
    ? (layouts[shape] ?? [
        [4, y],
        [4, y - 1.05],
        [2.8, y - 0.35],
        [5.2, y - 0.35],
        [2, 1.35],
        [6, 1.35],
      ])
    : [
        [1.5, 1.25],
        [4, 1.25],
        [6.5, 1.25],
      ];
  const allies = !help
    ? []
    : attack
      ? [
          [3.85, 4.9],
          [5.15, 4.84],
          [6.35, 4.7],
        ]
      : [
          [2.5, 4],
          [4, 4.55],
          [5.5, 4],
        ];
  const duration = Math.max(
    0,
    ...effects.filter((e) => ['periodic', 'aura', 'shield'].includes(e.kind)).map((e) => e.duration)
  );
  return {
    label: exPlans[def.key].label,
    detail: description,
    targets,
    allies,
    injured: steps.some(
      (s) => s.target.team === 'self' && s.effects.some((e) => ['heal', 'periodic'].includes(e.kind))
    ),
    last: Math.max(156, Math.ceil((duration + 1.25) * 60)),
  };
}
if (PC_MODE)
  for (const def of DEFAULT_UNITS) {
    if (exPlans[def.key] && !drills[def.key]) drills[def.key] = scenario(def);
  }

export const pixelVariants = {
  koyuki: ['폭탄 3타', '폭탄 10타', '폭탄 단타'],
  neru: ['일반', '체력 40%'],
};
export const pixelDrills = {};
const pixelSkills = new Map();
if (PC_MODE) for (const [id, ref] of Object.entries(pixelIndex)) {
  const def = DEFAULT_UNITS.find(d => d.key === ref.student);
  const skill = pixelSkill(id);
  registerPracticeSteps(skill, def.key);
  pixelSkills.set(id, skill);
  const drill = scenario({ ...def, skill });
  if (id === 'toki') drill.label = '장갑 전환';
  if (id === 'toki_armed') drill.label = '변신 후 · 관통 사격';
  if (id === 'yuuka') Object.assign(drill, drills.yuuka);
  const duration = Math.max(...skill.rules.map(r => r.steps.at(-1).atTick), Math.ceil(ref.duration * .84));
  drill.last = Math.max(drill.last, duration + 60, ...skill.rules.flatMap(r => r.steps.flatMap(s =>
    s.effects.filter(e => ['mark','periodic','aura','shield'].includes(e.kind)).map(e => s.atTick + Math.ceil(60*e.duration) + 36))));
  pixelDrills[id] = drill;
}

export function formation(key, pixel = false) {
  const { targets, allies = [] } = (pixel ? pixelDrills : drills)[key];
  return [key === 'yuuka' ? [4, 4.7] : [4, 6.25], ...targets, ...allies].map(([x, y]) => ({ x: x * CW, y: y * CH }));
}

export function training(key, star = 1, points, debuff = false, breakShield = false, pixel = false, choice = 0) {
  points ??= formation(key, pixel);
  const drill = (pixel ? pixelDrills : drills)[key];
  const base = pixel ? pixelIndex[key].student : key;
  const def = DEFAULT_UNITS.find((u) => u.key === base);
  const units = points.map(({ x, y }, i) => {
    const team = i > 0 && i <= drill.targets.length ? 1 : 0;
    const [u] = buildTeamBattlers([{ def, star: i ? 1 : star, items: [], col: 0, row: 0, uid: i }], team);
    // No ordinary attacks or movement. Keep the real caster stats and rules.
    Object.assign(u, { x, y, atkCd: 100, range: 20, mana: i ? 0 : u.manaMax });
    if (i) {
      u.skill = { type: 'none' };
      u.maxHp = team ? 4000 : 1000;
      u.hp = team ? u.maxHp : [780, 230, 510][i - drill.targets.length - 1];
      u.defense = 0;
    }
    return u;
  });
  if (pixel) units[0].skill = pixelSkills.get(key);
  const caster = units[0],
    battle = new Battle(units);
  // Keep random EX variants reproducible when the time slider is scrubbed.
  const variant = pixel && key === 'koyuki' ? [1,0,2][choice] : pixel && key === 'neru' && !choice ? 1 : 0;
  battle.ruleRandom = () => pixel && key === 'koyuki' ? [0.12,0.42,0.86][variant] : 0.42;
  if (pixel && key==='neru' && choice) caster.hp = Math.round(caster.maxHp * .4);
  if (drill.injured) caster.hp = Math.round(caster.maxHp * 0.48);
  if (debuff) caster.buffs.push({ stat: 'attack', adjust: -0.25, t: 2.5 });
  const events = [],
    visuals = [],
    log = [];
  const last = key === 'yuuka' && !pixel ? 444 : (drill.last ?? 156);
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
        if (ev.previewFor == null && events.at(-1) !== frame) events.push(frame);
      }
      if (ev.type === 'hit' && ev.dmg > 0)
        log.push({ name: '피해', amount: Math.round(ev.dmg), damage: ev.dmg, at: frame, unit: ev.u });
      if (ev.type === 'heal') log.push({ name: '회복', amount: ev.amt, at: frame, unit: ev.u });
      if (ev.type === 'shieldOn') log.push({ name: '보호막', amount: Math.round(ev.u.shield), at: frame, unit: ev.u });
    }
    battle.events.length = 0;
  }
  return {
    key,
    star,
    variant,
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
