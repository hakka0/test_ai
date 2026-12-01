import { BOARD_H, BOARD_W, CH, CW, SKILL_MULT } from './data.js';
import { distanceInCells, headingInCells, withinRuleArea } from './rule-area.js';

const EPSILON_TIME = 1e-8;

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
  const allied = anchor === 'lowestAlly' || anchor === 'lowestOtherAlly';
  const team = allied ? unit.team : 1 - unit.team;
  const available = battle.alive(team).filter((candidate) => inRange(candidate) && (anchor !== 'lowestOtherAlly' || candidate !== unit));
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
    angle: target.angle, width: target.width, unit: target.shape === 'single' ? anchor : undefined,
  };
}

function targetsIn(battle, source, target, area) {
  if (area.shape === 'single') {
    return area.unit.alive && matchesTeam(source, area.unit, target.team) ? [area.unit] : [];
  }
  const candidates = battle.units.filter((unit) => unit.alive && matchesTeam(source, unit, target.team) && withinRuleArea(area, unit));
  if (target.limit === 0) return candidates;
  return candidates.sort(byDistance(area)).slice(0, target.limit);
}

function meetsCondition(battle, unit, anchor, target, area, condition) {
  switch (condition.kind) {
    case 'selfHp': return hpRatio(unit) * 100 <= condition.percent;
    case 'targetHp': return hpRatio(anchor) * 100 <= condition.percent;
    case 'areaTargets': return targetsIn(battle, unit, target, area).length >= condition.count;
    case 'allyStudent': return battle.units.some((other) => other !== unit && other.team === unit.team
      && other.def.studentId === condition.studentId);
    case 'elapsed': return battle.time >= condition.seconds;
    case 'mana': return unit.mana >= condition.amount;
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

function applyEffect(battle, source, unit, effect, power) {
  if (!unit.alive) return;
  switch (effect.kind) {
    case 'damage': {
      const amount = (effect.amount + battle.effAtk(source) * effect.attack) * power;
      if (amount > 0) battle.hurt(source, unit, amount, { skill: true, ang: source.aim });
      break;
    }
    case 'healthDamage': {
      const amount = battle.effAtk(source) * effect.attack * (1 + hpRatio(unit) * (effect.high - 1)) * power;
      if (amount > 0) battle.hurt(source, unit, amount, { skill: true, ang: source.aim });
      break;
    }
    case 'heal': {
      const before = unit.hp;
      battle.heal(unit, (effect.amount + unit.maxHp * effect.percent / 100) * power, source);
      battle.emit('heal', { u: unit, amt: Math.round(unit.hp - before), from: source });
      break;
    }
    case 'shield':
      battle.addShield(unit, (effect.amount + unit.maxHp * effect.percent / 100) * power, effect.duration, source);
      break;
    case 'buff': {
      const speedScale = Math.min(SKILL_MULT[source.star - 1], 1.6);
      unit.buffs.push({ atkp: effect.attack * power / 100, as: effect.speed * speedScale / 100, t: effect.duration });
      battle.emit('buff', { u: unit });
      break;
    }
    case 'taunt': unit.tauntT = Math.max(unit.tauntT, effect.duration); break;
    case 'stun': unit.stunT = Math.max(unit.stunT, effect.duration); break;
    case 'cleanse':
      unit.stunT = 0;
      battle.ruleCombat?.clearMarks(unit);
      unit.buffs = unit.buffs.filter((buff) => !(buff.adjust < 0) && !(buff.stat === 'hurt' && buff.adjust > 0));
      break;
    case 'deploy':
      battle.placeDevice(source, unit, effect);
      break;
    case 'mark':
      battle.ruleCombat.addMark(source, unit, effect, power);
      break;
    case 'adjust': {
      unit.buffs.push({ stat: effect.stat, adjust: effect.percent / 100, t: effect.duration });
      if (effect.percent > 0 && effect.stat !== 'hurt') battle.emit('buff', { u: unit });
      break;
    }
    case 'move': {
      const heading = headingInCells(source, unit);
      const dx = Math.cos(heading) * effect.distance * CW;
      const dy = Math.sin(heading) * effect.distance * CH;
      const mover = effect.motion === 'dash' ? source : unit;
      const sign = effect.motion === 'pull' ? -1 : 1;
      mover.x = Math.max(12, Math.min(BOARD_W - 12, mover.x + sign * dx));
      mover.y = Math.max(12, Math.min(BOARD_H - 12, mover.y + sign * dy));
      break;
    }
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
          this.battle.hurt(mark.source, target, mark.total, { skill: true, ignoreMarks: true });
        }
      }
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
    if (!unit.alive || unit.stunT > 0 || unit.skill.type !== 'rules') return false;
    const { battle } = this;
    const state = this.states.get(unit);
    if (state.lastCast === battle.time) return false;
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
      const cost = trigger === 'manaFull' ? unit.manaMax : rule.manaCost;
      if (unit.mana < cost) continue;
      const { target } = rule.steps[0];
      const anchor = findAnchor(battle, unit, target, subject);
      if (!anchor) continue;
      const area = makeArea(unit, anchor, target);
      if (area.shape === 'single' && targetsIn(battle, unit, target, area).length === 0) continue;
      const check = (condition) => meetsCondition(battle, unit, anchor, target, area, condition);
      if (rule.conditions.length && !(rule.match === 'all' ? rule.conditions.every(check) : rule.conditions.some(check))) continue;

      state.lastCast = battle.time;
      progress.count++;
      progress.until = battle.time + rule.cooldown;
      unit.mana -= cost;
      unit.castT = Math.max(unit.castT, 0.38);
      unit.castFlash = 1;
      unit.moving = false;
      unit.atkCd = Math.max(unit.atkCd, 0.3);
      battle.emit('cast', { u: unit, name: unit.skill.name });
      this.startStep({ unit, rule, subject, index: 0 }, area);
      return true;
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
    const at = this.battle.time + step.delay;
    const scheduled = { ...job, area, at };
    if (step.delay > 0) {
      if (step.warning.length) this.battle.emit('ruleVisual', { area, layers: step.warning, previewFor: step.delay, startedAt: this.battle.time });
      this.pending.push(scheduled);
    } else this.resolve(scheduled);
  }

  resolve(job) {
    const { area, unit, rule, index } = job;
    const step = rule.steps[index];
    const selected = targetsIn(this.battle, unit, step.target, area);
    const power = SKILL_MULT[unit.star - 1] * unit.skillAmp * this.battle.skillModifier(unit, 'skill');
    for (const effect of step.effects) {
      for (const target of selected) applyEffect(this.battle, unit, target, effect, power);
    }
    if (step.impact.length) this.battle.emit('ruleVisual', { area, layers: step.impact });
    if (index + 1 < rule.steps.length) this.startStep({ ...job, index: index + 1 });
  }
}
