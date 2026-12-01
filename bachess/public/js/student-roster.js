import { PC_STUDENTS } from './pc-students.js';
import { newRule, newStep, newVisual } from './rule-schema.js';

const attackMedian = { SG: 55, SMG: 29, AR: 43, HG: 38, MG: 23, SR: 75, GL: 52, RL: 62, RG: 70, MT: 59, FT: 28 };

// Game-specific effects and colors for the adapted skill actions.
const damageColors = { 2: '#ff9d50', 3: '#ffe174', 4: '#6cd8ff', 5: '#d18cff', 6: '#76f1b4' };
const motifColors = {
  beam: '#74e5ff', electric: '#9ea9ff', heal: '#91edbb', shield: '#69d9ff',
  smoke: '#a7a8c6', mark: '#f79dbc', dash: '#fff5bb',
};
const teams = {
  self: { team: 'self', anchor: 'self' },
  enemy: { team: 'enemy', anchor: 'nearestEnemy' },
  ally: { team: 'ally', anchor: 'lowestAlly' },
  other: { team: 'otherAlly', anchor: 'lowestOtherAlly' },
};

function effectFromPlan([kind, value, second, third, fourth]) {
  switch (kind) {
    case 'damage': return { kind, amount: 0, attack: value, ...second };
    case 'healthDamage': return { kind, attack: value, high: second };
    case 'heal': return { kind, amount: value, percent: second ?? 0, edgeBonus: third };
    case 'shield': return { kind, amount: value, percent: second, duration: third, refund: fourth };
    case 'mana': return { kind, amount: value };
    case 'cleanse':
    case 'reload': return { kind };
    case 'stun':
    case 'taunt': return { kind, duration: value };
    case 'focus': return { kind, duration: value };
    case 'adjust': return { kind, stat: value, percent: second, duration: third, ...fourth };
    case 'deploy':
    case 'periodic':
    case 'aura':
    case 'control':
    case 'manaDiscount':
    case 'attackForm':
    case 'charge': return { kind, ...value };
    case 'healOnHit': return { kind, amount: value, duration: second };
    case 'strain': return { kind, percent: value, basis: second };
    case 'move': return { kind, motion: value, distance: second };
    case 'mark': return { kind, mode: value, percent: second, attack: third, duration: fourth };
    default: throw new Error(`Unknown student ability effect: ${kind}`);
  }
}

function buildStep(student, plan, index, weapon) {
  const step = newStep();
  const { shape, limit = 0 } = plan;
  const hostile = plan.team === 'enemy';
  const ground = shape !== 'single' && shape !== 'chain';
  const { team, anchor } = teams[plan.team];
  const length = Math.max(2, Math.min(7, weapon.range + (shape === 'line' ? 1 : 0.5)));
  const search = plan.search ?? (hostile ? Math.max(2, weapon.range + 1) : 8);
  const kind = plan.visual ?? (shape === 'line' ? 'beam'
    : shape === 'cluster' ? 'salvo'
    : plan.actions.some(([action]) => action === 'mark' || action === 'focus') ? 'mark'
    : plan.actions.some(([action]) => action === 'shield') ? 'shield'
    : plan.actions.some(([action, value]) => action === 'heal' || action === 'periodic' && value.mode !== 'damage') ? 'heal'
    : hostile ? (ground ? 'salvo' : 'sparks') : 'flash');
  const color = plan.color ?? motifColors[kind] ?? (hostile ? damageColors[student.visual] ?? '#ffc966' : '#5ee3ae');
  step.delay = plan.delay ?? (index > 0 ? 0.1 : ground ? 0.45 : 0.22);
  step.target = {
    ...step.target, shape, team, anchor: plan.anchor ?? anchor, search, limit, length: plan.length ?? length,
    width: plan.width ?? (shape === 'line' ? 1.2 : step.target.width),
    radius: plan.radius ?? (shape === 'circle' ? (hostile ? 1.65 : 2.35) : step.target.radius),
    angle: plan.angle ?? step.target.angle, count: plan.count ?? step.target.count,
  };
  if (ground && (!index || step.delay > 0.25)) {
    step.warning = [{ ...newVisual(), kind: 'field', color, opacity: 68 }];
  }
  step.impact = [
    { ...newVisual(), kind, color, duration: plan.visualDuration ?? 0.55, size: ground ? 1.2 : 0.9 },
    ...(ground ? [{ ...newVisual(), kind: 'field', color, opacity: 36, duration: 0.3 }] : []),
  ];
  step.effects = plan.actions.map(effectFromPlan);
  return step;
}

function skillFor(student, weapon) {
  const { ability } = student;
  const rules = [...(ability.variants ?? []), ability, ...(ability.passives ?? [])].map((plan) => {
    const rule = { ...newRule(), trigger: plan.trigger ?? 'manaFull', cooldown: plan.cooldown ?? 1.5,
      conditions: [...(plan.conditions ?? [])], display: plan.display ?? 'cast', fullManaCost: plan.manaCost ?? 0 };
    if (plan.interval) rule.interval = plan.interval;
    rule.steps = plan.steps.map((step, index) => buildStep(student, step, index, weapon));
    if (rule.steps[0].target.team === 'enemy' && !rule.conditions.some((condition) => condition.kind === 'areaTargets')) {
      rule.conditions.push({ kind: 'areaTargets', count: 1 });
    }
    return rule;
  });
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

  return PC_STUDENTS.map(({ key, slug, art, studentId, name, nameEn, armor, damageType, school, role, weapon, cost, sourceStats, ability, visual }) => {
    const [hp, attack, defense] = sourceStats;
    const [hpBase, attackBase] = baselines.get(weapon);
    const profile = weapons[weapon];
    const fallback = appearance.get(key);
    return {
      hair: fallback?.hair ?? '#48557a', eye: fallback?.eye ?? '#58a8d8',
      style: fallback?.style ?? 'long', acc: fallback?.acc ?? 'none',
      halo: fallback?.halo ?? '#9ad0ff', outfit: fallback?.outfit ?? ['#f4f7fb', schools[school].color],
      key, studentId, name, nameEn, armor, damageType, weapon, school, role, cost,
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
