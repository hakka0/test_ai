import { PC_STUDENTS } from './pc-students.js';
import { newRule, newStep, newVisual } from './rule-schema.js';

const attackMedian = { SG: 55, SMG: 29, AR: 43, HG: 38, MG: 23, SR: 75, GL: 52, RL: 62, RG: 70, MT: 59, FT: 28 };

// Game-specific effects and colors for the adapted skill actions.
const damageColors = { 2: '#ff9d50', 3: '#ffe174', 4: '#6cd8ff', 5: '#d18cff', 6: '#76f1b4' };
const teams = {
  self: { team: 'self', anchor: 'self' },
  enemy: { team: 'enemy', anchor: 'nearestEnemy' },
  ally: { team: 'ally', anchor: 'lowestAlly' },
  other: { team: 'otherAlly', anchor: 'lowestOtherAlly' },
};

function effectFromPlan([kind, value, second, third, fourth]) {
  switch (kind) {
    case 'damage': return { kind, amount: 0, attack: value };
    case 'healthDamage': return { kind, attack: value, high: second };
    case 'heal': return { kind, amount: value, percent: 0 };
    case 'shield': return { kind, amount: value, percent: second, duration: third };
    case 'mana': return { kind, amount: value };
    case 'cleanse': return { kind };
    case 'stun':
    case 'taunt': return { kind, duration: value };
    case 'adjust': return { kind, stat: value, percent: second, duration: third };
    case 'deploy': return { kind, mode: value, health: second, power: third, duration: fourth };
    case 'move': return { kind, motion: value, distance: second };
    case 'mark': return { kind, mode: value, percent: second, attack: third, duration: fourth };
    default: throw new Error(`Unknown student ability effect: ${kind}`);
  }
}

function buildStep(student, plan, index, weapon) {
  const step = newStep();
  const { shape, limit = 0 } = plan;
  const hostile = plan.team === 'enemy';
  const ground = shape !== 'single';
  const { team, anchor } = teams[plan.team];
  const length = Math.max(2, Math.min(7, weapon.range + (shape === 'line' ? 1 : 0.5)));
  const search = hostile ? Math.max(2, weapon.range + 1) : 8;
  const color = hostile ? damageColors[student.visual] ?? '#ffc966' : '#5ee3ae';
  step.delay = plan.delay ?? (index > 0 ? 0.1 : ground ? 0.45 : 0.22);
  step.target = {
    ...step.target, shape, team, anchor: plan.anchor ?? anchor, search, limit, length: plan.length ?? length,
    width: plan.width ?? (shape === 'line' ? 1.2 : step.target.width),
    radius: plan.radius ?? (shape === 'circle' ? (hostile ? 1.65 : 2.35) : step.target.radius),
    angle: plan.angle ?? step.target.angle,
  };
  if (ground && (!index || step.delay > 0.25)) {
    step.warning = [{ ...newVisual(), kind: 'field', color, opacity: 68 }];
  }
  step.impact = [
    { ...newVisual(), kind: hostile ? 'ring' : 'flash', color, duration: 0.45, size: ground ? 1.35 : 0.9 },
    ...(ground ? [{ ...newVisual(), kind: 'field', color, opacity: 36, duration: 0.3 }] : []),
  ];
  step.effects = plan.actions.map(effectFromPlan);
  return step;
}

function skillFor(student, weapon) {
  const { ability, slug } = student;
  const base = newRule();
  base.cooldown = 1.5;
  base.steps = ability.steps.map((step, index) => buildStep(student, step, index, weapon));
  if (base.steps[0].target.team === 'enemy') base.conditions.push({ kind: 'areaTargets', count: 1 });
  const rules = [base];

  const partnerId = slug === 'momoi' ? 10016 : slug === 'midori' ? 13011 : undefined;
  if (partnerId) {
    const combined = structuredClone(base);
    combined.conditions.push({ kind: 'allyStudent', studentId: partnerId });
    base.steps = base.steps.slice(0, 1);
    rules.unshift(combined);
  }

  if (slug === 'makoto' || slug === 'niya') {
    const largeGroup = structuredClone(base);
    largeGroup.conditions.push({ kind: 'areaTargets', count: 4 });
    for (const effect of largeGroup.steps[0].effects) {
      if (effect.kind === 'damage') effect.attack = Math.round(effect.attack * 1.35 * 10) / 10;
    }
    rules.unshift(largeGroup);
  }

  return { type: 'rules', name: ability.name, mana: [Math.round(ability.mana * 0.37), ability.mana], rules };
}

function median(values) {
  const sorted = values.sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

export function createPcStudentRoster(schools, weapons, appearance) {
  const byWeapon = new Map();
  for (const student of PC_STUDENTS) {
    if (!byWeapon.has(student.weapon)) byWeapon.set(student.weapon, []);
    byWeapon.get(student.weapon).push(student.sourceStats);
  }
  const baselines = new Map([...byWeapon].map(([weapon, stats]) => [
    weapon, [median(stats.map(([hp]) => hp)), median(stats.map(([, attack]) => attack))],
  ]));

  return PC_STUDENTS.map(({ key, slug, art, studentId, name, nameEn, school, role, weapon, cost, sourceStats, ability, visual }) => {
    const [hp, attack, defense] = sourceStats;
    const [hpBase, attackBase] = baselines.get(weapon);
    const profile = weapons[weapon];
    const fallback = appearance.get(key);
    return {
      hair: fallback?.hair ?? '#48557a', eye: fallback?.eye ?? '#58a8d8',
      style: fallback?.style ?? 'long', acc: fallback?.acc ?? 'none',
      halo: fallback?.halo ?? '#9ad0ff', outfit: fallback?.outfit ?? ['#f4f7fb', schools[school].color],
      key, studentId, name, nameEn, weapon, school, role, cost,
      ...(art === 'toon' ? { imageKey: slug } : { expansionArt: slug }),
      stats: {
        hp: Math.round(600 * hp / hpBase),
        atk: Math.round(attackMedian[weapon] * attack / attackBase * 10) / 10,
        def: Math.round(defense * 0.04) / 100,
        range: profile.range,
        as: profile.as,
      },
      skill: skillFor({ slug, ability, visual }, profile),
    };
  });
}
