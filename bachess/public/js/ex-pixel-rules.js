// PC lab only. Keep each board action's total budget, area and conditions.
// The reference clock is 30 Hz. The practice battle steps at 60 Hz.
import { DEFAULT_UNITS } from './data.js';
import { pixelIndex } from './ex-pixel-index.js';
const damage = e => e.kind === 'damage' || e.kind === 'healthDamage';
const byKey = new Map(DEFAULT_UNITS.map(u => [u.key, u]));

function hitClock(key, variant, ref) {
  const positives = ref.events.filter(([, weight]) => weight > 0).map(([frame]) => frame);
  const weights = ref.hits[key === 'koyuki' ? variant % 3 : 0];
  // Multiple areas, chain recipients and damage zones already resolve per target.
  if (!weights || (weights.length < 2 && key !== 'koyuki') || ['midori','hinata','mutsuki'].includes(key)) return null;
  let ticks = positives;
  let basis = 'release';
  if (key === 'mika') {
    // The 50% meteor is the delayed child of the second release.
    ticks = [...positives.filter(f => f !== 32), 32 + 92];
    basis = 'delayed-child';
  } else if (key === 'koyuki') {
    ticks = [[1,2,4,7,11,13,15,17,18,20],[1,10,20],[20]][variant % 3].map(f => 18 + f);
    basis = 'internal';
  } else if (key === 'renge') {
    ticks = [1,...ref.internal,55].map(f => 42+f);
    basis = 'internal';
  } else if (ref.internal.length === weights.length && ticks.length !== weights.length) {
    ticks = ref.internal.map(f => (positives[0] ?? 0) + f);
    basis = 'internal';
  } else if (ticks.length > weights.length) {
    // Pre-cast reloads and separate buff applications are not bullets.
    ticks = key === 'meru' || key === 'junko' || key === 'momoi'
      ? ticks.slice(0,weights.length) : ticks.slice(-weights.length);
  } else if (ticks.length < weights.length) {
    // A single projectile can carry many subhits without public subhit times.
    const start = ticks[0] ?? 0;
    ticks = weights.map((_,i) => start + Math.round(i * Math.min(3,(ref.duration-start)/weights.length)));
    basis = 'estimated';
  }
  const total = weights.reduce((a,b) => a+b,0);
  if (!total || ticks.length !== weights.length) throw Error('Invalid EX timing '+key);
  return { ticks, fractions: weights.map(w => w/total), basis };
}

function adapt(key, rule, variant, ref) {
  const original = rule.steps;
  const release = ref.events.map(([frame]) => frame);
  const clock = hitClock(key,variant,ref);
  const hits = original.filter(s => s.effects.some(damage));
  const once = original.filter(s => !hits.includes(s));
  const schedule = [];
  const add = (step, at, basis) => schedule.push({...step, at, basis});
  if (key === 'toki') {
    add(original.at(-1),release[0],'release');
  } else if (key === 'toki_armed') {
    add(original[0],release[1],'release');
    add(original[1],release[2],'release');
    for(const offset of ref.internal) {
      const step=structuredClone(original[2]);
      step.effects[0].attack /= ref.internal.length;
      add(step, release[4]+offset, 'internal');
    }
  } else if (clock && hits.length && hits.every(s=>s.effects.filter(damage).length===1)) {
    const budget=hits.flatMap(s=>s.effects.filter(damage)).reduce((sum,e)=>sum+e.attack,0);
    const extras=hits.flatMap(s=>s.effects.filter(e=>!damage(e)));
    const first = hits[0];
    clock.ticks.forEach((at,i)=>{
      const step=structuredClone(first);
      const main=step.effects.find(damage);
      main.attack = budget * clock.fractions[i];
      step.effects=[main];
      // Do not repeatedly apply a stun, mark, burn or stat modifier per bullet.
      if (key==='kasumi' || key==='kikyou') {
        if (i===0) step.effects.unshift(...extras);
      } else if(i===clock.ticks.length-1) step.effects.push(...extras);
      if (i) step.target.anchor='previousArea';
      add(step,at,clock.basis);
    });
    for (const step of once) {
      const at=key==='maki' ? release[0] : Math.max(release.at(-1),clock.ticks.at(-1));
      add(step,at,'release');
    }
  } else {
    for (const [i,step] of original.entries()) {
      const prior=schedule.at(-1);
      if (i && (step.target.anchor==='previousArea' || i>=release.length)) {
        add(step,prior.at+Math.round(step.delay*30),'board');
      } else {
        add(step,release[i],'release');
      }
    }
  }
  schedule.sort((a,b)=>a.at-b.at);
  rule.steps=schedule.map((s,i)=>{
    const atTick=Math.max(6,Math.round(s.at*2*.42));
    s.atTick=atTick;
    s.delay=(atTick-(i?schedule[i-1].atTick:0))/60;
    return s;
  });
  // Flattening a split burst does not change its target eligibility.
}

export function pixelSkill(key) {
  const ref=pixelIndex[key];
  const skill=structuredClone(byKey.get(ref.student).skill);
  skill.rules.forEach((r,i)=>adapt(key,r,i,ref));
  return skill;
}
