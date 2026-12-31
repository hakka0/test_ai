import { exPlans } from './ex-plans.js';
import { BOARD_H, BOARD_W, CH, CW, DEFAULT_UNITS, SKILL_MULT } from './data.js';
import { clusterCircles, distanceInCells, headingInCells, ruleAreaHits, selectRuleChain, withinRuleArea } from './rule-area.js';

const EPSILON_TIME = 1e-8;

// Only the built-in PC plans opt into these sequences. Replaced editor rules
// keep their own delays, geometry, number of hits and visual layers.
const presentations = new WeakMap();
for (const def of DEFAULT_UNITS) {
  if (!exPlans[def.key] && !['hibiki', 'serina'].includes(def.key)) continue;
  for (const rule of def.skill.rules ?? []) {
    rule.steps.forEach((step, index) => {
      presentations.set(step, def.key === 'aru' && index === 1 ? 'detonation' : def.key);
    });
  }
}

// Only the opt-in practice scene supplies generated steps. Never infer a
// presentation from a student's name on a user-authored rule.
export function registerPracticeSteps(skill, key) {
  for (const rule of skill.rules) {
    rule.steps.forEach((step, i) => presentations.set(step, key === 'aru' && i === 1 ? 'detonation' : key));
  }
}

function matchesTeam(source, unit, team) {
  if (team === 'self') return unit === source;
  if (team === 'all') return true;
  if (team === 'otherAlly') return unit !== source && unit.team === source.team;
  return (unit.team === source.team) === (team === 'ally');
}

function hpRatio(unit) { return unit.hp / unit.maxHp; }
function byDistance(center) {
  return (a, b) => distanceInCells(center, a) - distanceInCells(center, b) || a.id - b.id;
}

function findAnchor(battle, unit, target, subject) {
  const { anchor, search } = target;
  if (anchor === 'self') return unit;
  const inRange = (candidate) => candidate && distanceInCells(unit, candidate) <= search;
  if (anchor === 'currentEnemy') return unit.target?.alive && inRange(unit.target) ? unit.target : null;
  if (anchor === 'eventUnit') return inRange(subject) ? subject : null;
  const otherAlly = anchor === 'lowestOtherAlly' || anchor === 'strongestAlly';
  const allied = anchor === 'lowestAlly' || otherAlly;
  const team = allied ? unit.team : 1 - unit.team;
  const available = battle.alive(team).filter((candidate) =>
    inRange(candidate) && (!otherAlly || candidate !== unit) && (!allied || !candidate.deviceOwner));
  if (anchor === 'strongestAlly') return available.sort((a, b) => battle.effAtk(b) - battle.effAtk(a) || a.id - b.id)[0];
  if (allied) {
    const nearer = byDistance(unit);
    return available.sort((a, b) => hpRatio(a) - hpRatio(b) || nearer(a, b))[0];
  }
  return available.sort(byDistance(unit))[0];
}

function makeArea(unit, anchor, target) {
  const other = anchor === unit ? unit.target : anchor;
  const heading = other && other !== unit && distanceInCells(unit, other) > 0
    ? headingInCells(unit, other)
    : Math.atan2(Math.sin(unit.aim) / CH, Math.cos(unit.aim) / CW);
  return {
    x: anchor.x, y: anchor.y, heading, shape: target.shape, radius: target.radius, length: target.length,
    sourceX: unit.x, sourceY: unit.y,
    angle: target.angle, width: target.width, count: target.count,
    unit: target.shape === 'single' || target.shape === 'chain' ? anchor : undefined,
  };
}

function targetsIn(battle, source, target, area) {
  const eligible = (unit) => unit?.alive && matchesTeam(source, unit, target.team);
  if (area.shape === 'single') {
    return eligible(area.unit) ? [area.unit] : [];
  }
  if (area.shape === 'chain') {
    return selectRuleChain(area.unit, battle.units.filter(eligible), area.radius, target.limit || 18);
  }
  const candidates = battle.units.filter((unit) => eligible(unit) && withinRuleArea(area, unit));
  if (area.shape === 'line') candidates.sort(byDistance(area));
  if (target.limit === 0) return candidates;
  return candidates.sort(byDistance(area)).slice(0, target.limit);
}

function meetsCondition(battle, unit, anchor, target, area, condition, roll) {
  switch (condition.kind) {
    case 'selfHp': return hpRatio(unit) * 100 <= condition.percent;
    case 'targetHp': return hpRatio(anchor) * 100 <= condition.percent;
    case 'areaTargets': return targetsIn(battle, unit, target, area).length >= condition.count;
    case 'allyStudent': return battle.units.some((other) => other !== unit && other.team === unit.team
      && other.def.studentId === condition.studentId);
    case 'elapsed': return battle.time >= condition.seconds;
    case 'mana': return unit.mana >= condition.amount;
    case 'charges': return (unit.exCharges ?? 0) >= condition.count;
    case 'allySchool': return new Set(battle.units.filter((other) => !other.deviceOwner && other.team === unit.team
      && other.def.school === unit.def.school).map((other) => other.def.key)).size >= condition.count;
    case 'devicesBelow': return battle.units.filter((other) => other.alive && other.deviceOwner === unit).length < condition.count;
    case 'roll': return roll >= condition.from && roll < condition.to;
    case 'enemyCount':
    case 'allyCount': {
      const center = condition.center === 'self' ? unit : anchor;
      const sameTeam = condition.kind === 'allyCount';
      return battle.units.filter((other) => other.alive && (other.team === unit.team) === sameTeam
        && distanceInCells(center, other) <= condition.radius + 1e-9).length >= condition.count;
    }
  }
  return false;
}

function applyEffect(battle, source, unit, effect, power, area, index, targetCount) {
  if (!unit.alive) return;
  if (effect.size && effect.size !== 'any' && effect.size !== (unit.def.size ?? (unit.isBoss ? 'large' : 'medium'))) return;
  if (effect.chance < 100 && Math.random() * 100 >= effect.chance) return;
  switch (effect.kind) {
    case 'damage': {
      if (effect.skipFirst === 'yes' && index === 0) break;
      const crit = effect.critical === 'always';
      const falloff = Math.max(0.3, 1 - index * (effect.falloff ?? 0) / 100);
      const overlaps = area.shape === 'cluster' ? ruleAreaHits(area, unit) : 1;
      const amount = (effect.amount + battle.effAtk(source) * effect.attack) * power * falloff * overlaps;
      if (amount > 0) {
        battle.hurt(source, unit, amount * (crit ? battle.effCritDamage(source) : 1), {
          skill: true, crit, ang: source.aim, pierce: (effect.pierce ?? 0) / 100,
        });
      }
      break;
    }
    case 'healthDamage': {
      const amount = battle.effAtk(source) * effect.attack * (1 + hpRatio(unit) * (effect.high - 1)) * power;
      if (amount > 0) battle.hurt(source, unit, amount, { skill: true, ang: source.aim });
      break;
    }
    case 'heal': {
      const before = unit.hp;
      const isEdge = area.shape === 'chain' && (index === 0 || index === targetCount - 1);
      const bonus = isEdge ? effect.edgeBonus ?? 0 : 0;
      battle.heal(unit, (effect.amount + bonus + unit.maxHp * effect.percent / 100) * power, source);
      battle.emit('heal', { u: unit, amt: Math.round(unit.hp - before), from: source });
      break;
    }
    case 'shield':
      battle.addShield(unit, (effect.amount + unit.maxHp * effect.percent / 100) * power, effect.duration, source, effect.refund, {
        recharge: (effect.recharge ?? 0) * power, defense: effect.defense ?? 0,
      });
      break;
    case 'buff': {
      const speedScale = Math.min(SKILL_MULT[source.star - 1], 1.6);
      unit.buffs.push({ atkp: effect.attack * power / 100, as: effect.speed * speedScale / 100, t: effect.duration });
      battle.emit('buff', { u: unit });
      break;
    }
    case 'taunt': unit.tauntT = Math.max(unit.tauntT, effect.duration); break;
    case 'stun': unit.stunT = Math.max(unit.stunT, effect.duration); break;
    case 'control':
      if (effect.mode === 'stun') unit.stunT = Math.max(unit.stunT, effect.duration);
      else {
        unit.ruleControl = { mode: effect.mode, source, until: battle.time + effect.duration };
        unit.retargetT = 0;
      }
      break;
    case 'focus':
      unit.focusUntil = Math.max(unit.focusUntil ?? 0, battle.time + effect.duration);
      for (const ally of battle.alive(source.team)) ally.retargetT = 0;
      break;
    case 'cleanse':
      unit.stunT = 0;
      unit.ruleControl = null;
      unit.focusUntil = 0;
      battle.ruleCombat?.clearMarks(unit);
      unit.buffs = unit.buffs.filter((buff) => !(buff.adjust < 0) && !(buff.stat === 'hurt' && buff.adjust > 0));
      break;
    case 'mark':
      battle.ruleCombat.addMark(source, unit, effect, power);
      break;
    case 'adjust': {
      unit.buffs.push({
        stat: effect.stat, adjust: effect.percent / 100, t: effect.duration, requiresCharge: effect.charged === 'yes',
      });
      if (effect.percent > 0 && effect.stat !== 'hurt') battle.emit('buff', { u: unit });
      break;
    }
    case 'move': {
      const gather = effect.motion === 'gather';
      const heading = gather ? headingInCells(unit, area) : headingInCells(source, unit);
      const distance = gather || effect.motion === 'pull'
        ? Math.min(distanceInCells(unit, gather ? area : source), effect.distance) : effect.distance;
      const dx = Math.cos(heading) * distance * CW;
      const dy = Math.sin(heading) * distance * CH;
      const mover = effect.motion === 'dash' ? source : unit;
      const sign = effect.motion === 'pull' ? -1 : 1;
      mover.x = Math.max(12, Math.min(BOARD_W - 12, mover.x + sign * dx));
      mover.y = Math.max(12, Math.min(BOARD_H - 12, mover.y + sign * dy));
      break;
    }
    case 'healOnHit':
      unit.buffs.push({ healOnHit: effect.amount * power, t: effect.duration, source });
      break;
    case 'strain': {
      const basis = effect.basis === 'max' ? unit.maxHp : unit.hp;
      unit.hp = Math.max(1, unit.hp - basis * effect.percent / 100);
      unit.hitFlash = 1;
      break;
    }
    case 'manaDiscount':
      unit.manaDiscount = { percent: effect.percent, count: effect.count };
      break;
    case 'reload': unit.atkCd = 0; break;
    case 'attackForm': unit.attackForm = { ...effect, until: battle.time + effect.duration }; break;
    case 'charge':
      unit.exCharges = Math.max(0, Math.min(effect.cap, (unit.exCharges ?? 0) + effect.amount));
      if (!unit.exCharges) unit.buffs = unit.buffs.filter((buff) => !buff.requiresCharge);
      break;
    case 'mana': unit.mana = Math.min(unit.manaMax, unit.mana + effect.amount); break;
  }
}

export class RuleCombat {
  constructor(battle) {
    this.battle = battle;
    const units = battle.units.filter((unit) => unit.skill.type === 'rules');
    this.states = new Map(units.map((unit) => [
      unit, { lastCast: -1, rules: unit.skill.rules.map(() => ({ count: 0, until: 0, pulse: 0 })) },
    ]));
    this.pending = [];
    this.marks = new Map();
    this.periodic = [];
    this.auras = [];
    this.signals = units.map((unit) => ({ unit, trigger: 'battleStart' }));
  }

  enqueue(unit, trigger, subject) {
    if (unit?.skill.type === 'rules' && unit.skill.rules.some((rule) => rule.trigger === trigger)) {
      this.signals.push({ unit, trigger, subject });
    }
  }

  advance() {
    const signals = this.signals;
    this.signals = [];
    const now = this.battle.time;
    for (const [target, marks] of this.marks) {
      if (!target.alive) { this.marks.delete(target); continue; }
      const active = marks.filter((mark) => mark.until > now + EPSILON_TIME);
      if (active.length) this.marks.set(target, active);
      else this.marks.delete(target);
      for (const mark of marks) {
        if (mark.until <= now + EPSILON_TIME && mark.total > 0) {
          this.battle.emit('ruleVisual', {
            area: { shape: 'single', unit: target },
            layers: [{ kind: 'salvo', color: '#f67b9f', duration: 0.55, size: 1.3, opacity: 90 }],
          });
          this.battle.hurt(mark.source, target, mark.total, { skill: true, ignoreMarks: true });
        }
      }
    }
    if (this.auras.length) this.auras = this.auras.filter((entry) => entry.until > now && entry.source.alive);
    if (this.periodic.length) {
      for (const job of this.periodic) {
        while (job.next <= now + EPSILON_TIME && job.next <= job.until + EPSILON_TIME) {
          this.pulse(job);
          job.next += job.effect.interval;
        }
      }
      this.periodic = this.periodic.filter((job) => job.next <= job.until + EPSILON_TIME
        && (!job.targetUnit || job.targetUnit.alive) && (job.effect.scope !== 'follow' || job.source.alive));
    }
    if (this.pending.length) {
      const due = this.pending.filter((job) => job.at <= now + EPSILON_TIME);
      this.pending = this.pending.filter((job) => job.at > now + EPSILON_TIME);
      for (const job of due.sort((a, b) => a.at - b.at)) this.resolve(job);
    }
    for (const { unit, trigger, subject } of signals) this.tryCast(unit, trigger, subject);
  }

  addMark(source, unit, effect, power) {
    const marks = this.marks.get(unit) ?? [];
    const active = marks.filter((mark) => mark.source !== source || mark.mode !== effect.mode);
    const damage = effect.attack * this.battle.effAtk(source) * power;
    active.push({ source, mode: effect.mode, damage, ratio: effect.percent / 100, total: 0, until: this.battle.time + effect.duration });
    this.marks.set(unit, active);
  }

  clearMarks(unit) { this.marks.delete(unit); }

  auraModifier(unit, stat) {
    let modifier = 0;
    for (const { source, target, area, effect } of this.auras) {
      if (source.alive && effect.stat === stat && matchesTeam(source, unit, target.team) && withinRuleArea(area, unit)) {
        modifier += effect.percent / 100;
      }
    }
    return modifier;
  }

  pulse({ source, target, area, targetUnit, effect, power, layers, visual }) {
    const current = effect.scope === 'follow' ? { ...area, x: source.x, y: source.y } : area;
    const selected = targetUnit ? [targetUnit] : targetsIn(this.battle, source, target, current);
    for (const unit of selected) {
      if (!unit.alive) continue;
      if (effect.mode === 'damage') {
        const overlaps = current.shape === 'cluster' ? ruleAreaHits(current, unit) : 1;
        this.battle.hurt(source, unit, (effect.amount + this.battle.effAtk(source) * effect.attack) * power * overlaps, { skill: true });
      } else {
        const basis = effect.mode === 'missingHeal' ? unit.maxHp - unit.hp : unit.maxHp;
        applyEffect(this.battle, source, unit, { kind: 'heal', amount: effect.amount + basis * effect.percent / 100, percent: 0 }, power, current, 0);
      }
    }
    if (layers.length) this.battle.emit('ruleVisual', {
      area: targetUnit ? { ...current, shape: 'single', unit: targetUnit } : current,
      layers, ...visual, pulse: true, selected,
    });
  }

  recordHit(source, target, damage) {
    for (const mark of this.marks.get(target) ?? []) {
      if (source.team !== mark.source.team) continue;
      if (mark.mode === 'stored') mark.total = Math.min(mark.damage, mark.total + damage * mark.ratio);
      else if (target.hp > 0) this.battle.hurt(mark.source, target, mark.damage, { skill: true, ignoreMarks: true });
    }
  }

  checkTurn(unit) {
    return this.tryCast(unit);
  }

  tryCast(unit, signal, subject) {
    if (!unit.alive || unit.stunT > 0 || unit.ruleControl || unit.skill.type !== 'rules') return false;
    const { battle } = this;
    const state = this.states.get(unit);
    if (state.lastCast === battle.time) return false;
    let roll;
    for (const [index, rule] of unit.skill.rules.entries()) {
      const { trigger } = rule;
      if (signal ? trigger !== signal : trigger !== 'interval' && trigger !== 'manaFull') continue;
      const progress = state.rules[index];
      if (trigger === 'interval') {
        const pulse = Math.floor((battle.time + EPSILON_TIME) / rule.interval);
        if (pulse <= progress.pulse) continue;
        progress.pulse = pulse;
      }
      if ((rule.limit && progress.count >= rule.limit) || battle.time + EPSILON_TIME < progress.until) continue;
      const discounted = trigger === 'manaFull' && unit.manaDiscount;
      const baseCost = trigger === 'manaFull' ? rule.fullManaCost || unit.manaMax : rule.manaCost;
      const cost = trigger === 'manaFull'
        ? baseCost - (discounted ? Math.floor(baseCost * discounted.percent / 100) : 0) : baseCost;
      if (unit.mana < cost) continue;
      const { target } = rule.steps[0];
      const anchor = findAnchor(battle, unit, target, subject);
      if (!anchor) continue;
      const area = makeArea(unit, anchor, target);
      if (area.shape === 'single' && targetsIn(battle, unit, target, area).length === 0) continue;
      const check = (condition) => {
        if (condition.kind === 'roll') roll ??= (battle.ruleRandom ?? Math.random)() * 100;
        return meetsCondition(battle, unit, anchor, target, area, condition, roll);
      };
      if (rule.conditions.length && !(rule.match === 'all' ? rule.conditions.every(check) : rule.conditions.some(check))) continue;

      state.lastCast = battle.time;
      progress.count++;
      progress.until = battle.time + rule.cooldown;
      unit.mana -= cost;
      if (discounted && --discounted.count === 0) unit.manaDiscount = null;
      if (rule.display !== 'passive') {
        unit.castT = Math.max(unit.castT, 0.38);
        unit.castFlash = 1;
        unit.moving = false;
        unit.atkCd = Math.max(unit.atkCd, 0.3);
        battle.emit('cast', { u: unit, name: unit.skill.name });
      }
      this.startStep({ unit, rule, subject, index: 0 }, area);
      return rule.display !== 'passive';
    }
    return false;
  }

  startStep(job, area) {
    const { unit, rule, subject, index } = job;
    const step = rule.steps[index];
    if (!area) {
      const prior = step.target.anchor === 'previousArea' ? job.area : null;
      const anchor = prior ? prior.unit ?? (step.target.shape === 'single' ? null : prior) : findAnchor(this.battle, unit, step.target, subject);
      if (!anchor) {
        if (index + 1 < rule.steps.length) this.startStep({ ...job, index: index + 1 });
        return;
      }
      area = makeArea(unit, anchor, step.target);
      if (prior) area.heading = prior.heading;
    }
    const ex = presentations.get(step);
    if (ex) {
      // Only Hibiki staggers the individual circles. Other clusters still
      // resolve as a single overlap-aware impact on the original clock.
      const areas = ex === 'hibiki' ? clusterCircles(area) : [area];
      areas.forEach((zone, i) => {
        const delay = step.delay + i * 0.1;
        const visual = {
          ex, source: unit, index: i, phase: index, team: step.target.team,
          immediate: delay === 0, kinds: step.effects.map(effect => effect.kind),
        };
        if (!delay) {
          this.resolve({ ...job, area: zone, visual });
          return;
        }
        this.battle.emit('ruleVisual', {
          area: zone, ...visual, layers: step.warning,
          selected: zone.shape === 'chain' ? targetsIn(this.battle, unit, step.target, zone) : undefined,
          previewFor: delay, startedAt: this.battle.time,
        });
        this.pending.push({ ...job, area: zone, at: this.battle.time + delay, visual });
      });
      return;
    }
    const at = this.battle.time + step.delay;
    const scheduled = { ...job, area, at };
    if (step.delay > 0) {
      if (rule.display !== 'passive' && step.warning.length) this.battle.emit('ruleVisual', { area, layers: step.warning, previewFor: step.delay, startedAt: this.battle.time });
      this.pending.push(scheduled);
    } else this.resolve(scheduled);
  }

  resolve(job) {
    const { area, unit, rule, index } = job;
    const step = rule.steps[index];
    const selected = targetsIn(this.battle, unit, step.target, area);
    const power = SKILL_MULT[unit.star - 1] * unit.skillAmp * this.battle.skillModifier(unit, 'skill');
    let fieldDuration = 0;
    for (const effect of step.effects) {
      const source = unit;
      const until = this.battle.time + effect.duration;
      if (effect.kind === 'periodic') {
        if (effect.scope === 'area') {
          this.periodic = this.periodic.filter((entry) => entry.source !== source || entry.effect !== effect);
          fieldDuration = Math.max(fieldDuration, effect.duration);
        }
        const recipients = effect.scope === 'unit' ? selected : [null];
        for (const targetUnit of recipients) {
          this.periodic.push({
            source, target: step.target, area, targetUnit, effect, power, layers: step.impact, visual: job.visual,
            until, next: this.battle.time + effect.interval,
          });
        }
      } else if (effect.kind === 'aura') {
        this.auras = this.auras.filter((entry) => entry.source !== source || entry.effect.stat !== effect.stat);
        this.auras.push({ source, target: step.target, area, effect, until });
        fieldDuration = Math.max(fieldDuration, effect.duration);
      } else if (effect.kind === 'deploy') {
        this.battle.placeDevice(source, area.unit ?? area, effect);
      } else {
        for (const [targetIndex, target] of selected.entries()) {
          applyEffect(this.battle, source, target, effect, power, area, targetIndex, selected.length);
        }
      }
    }
    if (fieldDuration && step.warning.length) {
      this.battle.emit('ruleVisual', {
        area, layers: step.warning, previewFor: fieldDuration, startedAt: this.battle.time, fieldOwner: unit, fieldStep: step, ...job.visual, field: true,
      });
    }
    if (rule.display !== 'passive' && step.impact.length) this.battle.emit('ruleVisual', { area, layers: step.impact, ...job.visual, selected });
    if (index + 1 < rule.steps.length) this.startStep({ ...job, index: index + 1 });
  }
}
