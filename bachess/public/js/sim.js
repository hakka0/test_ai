// 순수 전투 시뮬레이션 (DOM 의존 없음)
import {
  CW, CH, BOARD_W, BOARD_H, WEAPONS, ROLES, SKILL_MULT, STAR_MULT, ITEMS, SYNERGIES, SYNERGY_ORDER,
  baseStats, ENEMY_TYPES, waveFor, SIDE_ROWS, COLS, PC_MODE, synergyMatches,
} from './data.js';
import { RuleCombat } from './rule-combat.js';

const rand = Math.random;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function updateShieldAmount(unit) {
  unit.shield = unit.shields.reduce((largest, shield) => Math.max(largest, shield.amount), 0);
}

// ---------- 시너지 ----------
export function calcSynergies(defs) {
  const seen = new Set();
  const counts = {};
  for (const k of SYNERGY_ORDER) counts[k] = 0;
  for (const d of defs) {
    if (seen.has(d.key)) continue;
    seen.add(d.key);
    for (const key of SYNERGY_ORDER) {
      if (synergyMatches(SYNERGIES[key], d)) counts[key]++;
    }
  }
  const active = {};
  for (const k of SYNERGY_ORDER) {
    const s = SYNERGIES[k];
    let idx = -1;
    s.tiers.forEach((t, i) => { if (counts[k] >= t) idx = i; });
    active[k] = idx;
  }
  return { counts, active };
}

export function synergyStatsFor(def, active) {
  const t = {};
  const add = (o) => { for (const k in o) t[k] = (t[k] || 0) + o[k]; };
  for (const k of SYNERGY_ORDER) {
    const idx = active[k];
    if (idx < 0) continue;
    const s = SYNERGIES[k];
    const applies = s.teamWide || synergyMatches(s, def);
    if (applies) add(s.effects[idx].stats);
  }
  return t;
}

export function computeUnitStats(def, star, itemKeys, bonus) {
  const b = baseStats(def, star);
  const t = { hp: 0, hpPct: 0, atkPct: 0, asPct: 0, def: 0, mana0: 0, manaGain: 0, crit: 0, critDmg: 0, steal: 0,
    shield0: 0, range: 0, pen: 0, skillAmp: 0, regen: 0, hitMana: 0 };
  const add = (o) => { for (const k in o) t[k] = (t[k] || 0) + o[k]; };
  for (const ik of itemKeys || []) { const it = ITEMS[ik]; if (it) add(it.stats); }
  if (bonus) add(bonus);
  return {
    maxHp: Math.round((b.hp * (1 + t.hpPct)) + t.hp),
    atk: b.atk * (1 + t.atkPct),
    as: b.as * (1 + t.asPct),
    def: clamp(b.def + t.def, 0, 0.75),
    range: b.range + t.range,
    manaMax: b.manaMax,
    mana0: b.mana0 + t.mana0,
    manaGain: 1 + t.manaGain,
    crit: 0.05 + t.crit,
    critDmg: 1.5 + t.critDmg,
    steal: t.steal, shield0: t.shield0, pen: t.pen,
    skillAmp: 1 + t.skillAmp, regen: t.regen, hitMana: 1 + t.hitMana,
  };
}

// ---------- 전투원 생성 ----------
let uidSeq = 1;
function makeBattler(o) {
  const s = o.stats;
  return {
    id: uidSeq++, team: o.team, def: o.def, star: o.star, name: o.def.name, role: o.def.role, weapon: o.def.weapon,
    skill: o.def.skill, isBoss: !!o.boss, scale: o.scale || 1, enemyColor: o.enemyColor,
    x: (o.col + 0.5) * CW, y: (o.row + 0.5) * CH, hx: (o.col + 0.5) * CW, hy: (o.row + 0.5) * CH,
    maxHp: s.maxHp, hp: s.maxHp, atk: s.atk, as: s.as, defense: s.def, range: s.range, manaMax: s.manaMax,
    mana: Math.min(s.mana0, s.manaMax - 1), manaGain: s.manaGain, crit: s.crit, critDmg: s.critDmg,
    steal: s.steal, pen: s.pen, skillAmp: s.skillAmp, regen: s.regen, hitMana: s.hitMana,
    shield: s.shield0 || 0, shieldT: s.shield0 ? 99 : 0, tauntT: 0, stunT: 0, atkCd: 0.2 + rand() * 0.4, castT: 0,
    ...(PC_MODE ? { shields: s.shield0 ? [{ amount: s.shield0, until: 99, defense: 0 }] : [] } : {}),
    target: null, retargetT: 0, buffs: [], alive: true, deadT: 0, aim: o.team === 0 ? -Math.PI / 2 : Math.PI / 2,
    moving: false, volley: null, speed: o.boss ? 62 : (o.def.role === 'tank' ? 84 : 96),
    recoil: 0, hitFlash: 0, castFlash: 0, uid: o.uid, damageDealt: 0, damageTaken: 0, healDone: 0, items: o.items || [],
  };
}

export function buildPlayerBattlers(placed) {
  return buildTeamBattlers(placed, 0);
}

// PVP: 임의의 편성(placed)을 team(0|1)의 전투원으로 변환. team 1은 위쪽 절반에 좌우/상하 대칭으로 배치
export function buildTeamBattlers(placed, team) {
  const syn = calcSynergies(placed.map((p) => p.def));
  return placed.map((p, i) => makeBattler({
    team, def: p.def, star: p.star, items: p.items, uid: team === 0 ? p.uid : 100000 + i,
    col: team === 0 ? p.col : COLS - 1 - p.col, row: team === 0 ? SIDE_ROWS + p.row : SIDE_ROWS - 1 - p.row,
    stats: computeUnitStats(p.def, p.star, p.items, synergyStatsFor(p.def, syn.active)),
  }));
}
// 화면 없이 전투를 끝까지 계산 (봇 vs 봇)
export function simulateMatch(placedA, placedB) {
  const b = new Battle([...buildTeamBattlers(placedA, 0), ...buildTeamBattlers(placedB, 1)]);
  for (let i = 0; i < 4000 && !b.over; i++) { b.advance(0.1); b.events.length = 0; }
  return { winner: b.winner, a: b.survivors ? b.survivors.player : 0, b: b.survivors ? b.survivors.enemy : 0 };
}
export function buildEnemyBattlers(round) {
  const wave = waveFor(round);
  return wave.map((w) => {
    const t = ENEMY_TYPES[w.type];
    const wp = WEAPONS[t.weapon];
    const m = w.mult;
    const def = { key: 'e_' + w.type, name: t.name, role: t.role, weapon: t.weapon, cost: 1, school: null, isEnemy: true,
      skill: t.skill || { name: '-', type: 'none', mana: [999, 999] } };
    const stats = {
      maxHp: Math.round(t.hp * HPK * (t.boss ? Math.min(m, 1.5) : m)), atk: t.atk * ATKK * Math.pow(m, 0.85), as: wp.as * 0.95 * (t.boss ? 0.8 : 1),
      def: ROLES[t.role].def * 0.6 + (t.boss ? 0.1 : 0), range: wp.range + (t.boss ? 1 : 0), manaMax: def.skill.mana[1], mana0: def.skill.mana[0],
      manaGain: 1, crit: 0.05, critDmg: 1.5, steal: 0, shield0: 0, pen: 0, skillAmp: 1, regen: 0, hitMana: 1,
    };
    return makeBattler({ team: 1, def, star: 1, col: w.col, row: w.row, stats, boss: t.boss, scale: t.scale, enemyColor: t.color });
  });
}

// ---------- 전투 ----------
export const HPK = +(globalThis.__HPK ?? 2.6), ATKK = +(globalThis.__ATKK ?? 1.5);
export const FEVER_AT = 20;
const FEVER_DAMAGE = 1.5;
const FEVER_SUPPORT = 0.5;
const MOBILE_SUDDEN_AT = 38;
const HARD_END = 75;

export class Battle {
  constructor(units) {
    this.units = units;
    this.bullets = [];
    this.events = [];
    this.time = 0;
    this.over = false;
    this.winner = null;
    this.kills = 0;
    this.acc = 0;
    this.ruleCombat = PC_MODE && units.some((unit) => unit.skill.type === 'rules') ? new RuleCombat(this) : undefined;
  }
  emit(type, data) { data.type = type; this.events.push(data); }
  alive(team) { return this.units.filter((u) => u.alive && u.team === team); }
  // 60Hz 스텝 누적 오차로 20초가 되기 전에 피버타임이 시작되지 않도록 한다.
  get fever() { return PC_MODE && Math.round(this.time * 1000) > FEVER_AT * 1000; }

  advance(realDt, speed = 1) {
    if (this.over) return;
    this.acc += Math.min(realDt, 0.1) * speed;
    const h = 1 / 60;
    let guard = 0;
    while (this.acc >= h && guard++ < 12) {
      this.acc -= h;
      this.step(h);
      if (this.over) break;
    }
  }

  placeDevice(owner, position, { mode, health, power, duration, limit = 1, weapon = 'AR' }) {
    if (!owner.alive) return;
    const active = this.units.filter((unit) => unit.alive && unit.deviceOwner === owner && unit.def.device === mode);
    for (const unit of active.slice(0, Math.max(0, active.length - limit + 1))) {
      this.kill(unit, null);
    }
    if (weapon === 'cycle') {
      const cycle = owner.deviceCycle ?? 0;
      weapon = ['SG', 'AR', 'SR'][cycle % 3];
      [health, power] = [[29, 8], [17, 17], [12, 32]][cycle % 3];
      owner.deviceCycle = cycle + 1;
    }
    const profile = WEAPONS[weapon];
    const device = makeBattler({
      def: {
        key: `device-${mode}`, name: { turret: '지원 포탑', decoy: '유인 장치', medic: '회복 장치', cover: '엄폐물', tank: '포격 차량' }[mode],
        role: 'support', weapon, device: mode, skill: { type: 'none', name: '', mana: [0, 1] },
      },
      team: owner.team, col: 0, row: 0, star: 1, scale: mode === 'tank' ? 0.95 : 0.64,
      stats: {
        maxHp: Math.max(1, Math.round(owner.maxHp * health / 100)), atk: this.effAtk(owner) * power / 100,
        as: weapon === 'AR' ? 1 : profile.as, def: 0.08, range: weapon === 'AR' ? 4 : profile.range,
        mana0: 0, manaMax: 1, manaGain: 0, hitMana: 0,
        crit: 0, critDmg: 1, skillAmp: 1, shield0: 0, pen: 0, regen: 0, steal: 0,
      },
    });
    const ahead = position === owner ? 0.65 * CW : 0;
    const x = clamp(position.x + ahead * Math.cos(owner.aim), 20, BOARD_W - 20);
    const y = clamp(position.y + ahead * Math.sin(owner.aim), 20, BOARD_H - 20);
    Object.assign(device, { x, y, hx: x, hy: y, speed: 0, aim: owner.aim, deviceOwner: owner, deviceUntil: this.time + duration });
    if (mode === 'decoy') device.tauntT = duration;
    this.units.push(device);
  }

  updateMedic(device) {
    if (device.atkCd > 0) return;
    const target = this.alive(device.team).filter((ally) => !ally.deviceOwner && ally.hp < ally.maxHp
      && dist(device, ally) <= CW * 2.5)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (!target) return;
    device.atkCd = 1.25;
    const before = target.hp;
    this.heal(target, device.atk, device.deviceOwner);
    this.emit('heal', { u: target, amt: Math.round(target.hp - before), from: device });
  }

  skillModifier(unit, stat) {
    let multiplier = 1;
    for (const buff of unit.buffs) {
      if (buff.stat === stat && (!buff.requiresCharge || unit.exCharges > 0)) multiplier += buff.adjust;
    }
    if (PC_MODE && stat === 'defense') {
      multiplier += unit.shields.reduce((highest, shield) => Math.max(highest, shield.defense), 0) / 100;
    }
    multiplier += this.ruleCombat?.auraModifier(unit, stat) ?? 0;
    return clamp(multiplier, 0.15, 4);
  }
  effAs(u) { let b = 0; for (const f of u.buffs) b += f.as || 0; return u.as * (1 + b) * this.skillModifier(u, 'speed'); }
  effAtk(u) { let b = 0; for (const f of u.buffs) b += f.atkp || 0; return u.atk * (1 + b) * this.skillModifier(u, 'attack'); }
  effCritDamage(u) { return u.critDmg * this.skillModifier(u, 'critDamage'); }

  step(dt) {
    const wasFever = this.fever;
    this.time += dt;
    const us = this.units;
    if (!wasFever && this.fever) {
      for (const u of us) {
        u.shield *= FEVER_SUPPORT;
        if (PC_MODE) {
          for (const shield of u.shields) {
            shield.amount *= FEVER_SUPPORT;
            if (shield.recharge) {
              shield.max *= FEVER_SUPPORT;
              shield.recharge *= FEVER_SUPPORT;
            }
          }
        }
      }
    }
    if (PC_MODE) for (const u of us) this.expireShields(u);
    this.ruleCombat?.advance();
    for (const u of us) {
      if (!u.alive) { u.deadT += dt; continue; }
      if (u.deviceOwner && (this.time >= u.deviceUntil || !u.deviceOwner.alive)) {
        this.kill(u, null);
        continue;
      }
      // 타이머
      u.recoil = Math.max(0, u.recoil - dt * 7);
      u.hitFlash = Math.max(0, u.hitFlash - dt * 6);
      u.castFlash = Math.max(0, u.castFlash - dt * 3);
      if (u.tauntT > 0) u.tauntT -= dt;
      if (!PC_MODE && u.shieldT > 0) {
        u.shieldT -= dt;
        if (u.shieldT <= 0) {
          if (u.shieldRefund) {
            const before = u.hp;
            this.heal(u, u.shield * u.shieldRefund / 100);
            if (u.hp > before) this.emit('heal', { u, amt: Math.round(u.hp - before), from: u });
          }
          u.shield = 0;
          u.shieldRefund = 0;
        }
      }
      if (u.buffs.length) { for (const f of u.buffs) f.t -= dt; u.buffs = u.buffs.filter((f) => f.t > 0); }
      if (u.regen) this.heal(u, u.maxHp * u.regen * dt);
      if (!PC_MODE && this.time > MOBILE_SUDDEN_AT) this.hurtRaw(u, u.maxHp * 0.05 * dt);
      if (!u.alive) continue;
      u.atkCd -= dt;
      if (u.stunT > 0) { u.stunT = Math.max(0, u.stunT - dt); u.moving = false; continue; }
      if (u.def.device === 'decoy' || u.def.device === 'cover') continue;
      if (u.def.device === 'medic') { this.updateMedic(u); continue; }
      if (u.ruleControl && u.ruleControl.until <= this.time) {
        u.ruleControl = null;
        u.retargetT = 0;
      }
      if (u.ruleControl?.mode === 'fear') {
        const threat = u.ruleControl.source;
        const away = Math.atan2(u.y - threat.y, u.x - threat.x);
        u.x += Math.cos(away) * u.speed * dt;
        u.y += Math.sin(away) * u.speed * dt;
        u.aim = away;
        u.moving = true;
        continue;
      }
      if (u.castT > 0) { u.castT -= dt; u.moving = false; }
      if (u.volley) this.stepVolley(u, dt);
      if (u.castT > 0) continue;
      // 타겟
      u.retargetT -= dt;
      if (!u.target || !u.target.alive || u.retargetT <= 0) { u.target = this.pickTarget(u); u.retargetT = 0.5; }
      const t = u.target;
      if (t) u.aim = Math.atan2(t.y - u.y, t.x - u.x);
      if (u.skill.type === 'rules' && u.ruleControl?.mode !== 'confusion' && this.ruleCombat?.checkTurn(u)) continue;
      if (!t) { u.moving = false; continue; }
      const d = dist(u, t);
      const reach = u.range * this.skillModifier(u, 'range') * 82 + 40 + t.scale * 8;
      // 스킬
      if (u.skill.type !== 'rules' && u.mana >= u.manaMax && u.skill.type !== 'none' && u.ruleControl?.mode !== 'confusion') {
        if (this.canCast(u, d, reach)) { this.castSkill(u); continue; }
      }
      if (d <= reach) {
        u.moving = false;
        if (u.atkCd <= 0) this.fire(u);
      } else {
        u.moving = true;
        const sp = u.speed * this.skillModifier(u, 'walk') * dt;
        u.x += ((t.x - u.x) / d) * sp;
        u.y += ((t.y - u.y) / d) * sp;
      }
    }
    this.separate();
    this.stepBullets(dt);
    // 종료 판정
    const a = this.alive(0).filter((u) => !u.deviceOwner).length;
    const b = this.alive(1).filter((u) => !u.deviceOwner).length;
    for (let i = us.length - 1; i >= 0; i--) {
      if (us[i].deviceOwner && !us[i].alive && us[i].deadT >= 0.45) us.splice(i, 1);
    }
    if (a === 0 || b === 0 || this.time > HARD_END) {
      this.over = true;
      this.winner = b === 0 && a > 0 ? 0 : (a === 0 && b > 0 ? 1 : (a === 0 && b === 0 ? 1 : 1));
      this.survivors = { player: a, enemy: b };
      this.emit('end', { winner: this.winner });
    }
  }

  pickTarget(u) {
    const control = u.ruleControl;
    if (control?.mode === 'provoke' && control.source.alive) return control.source;
    const sameTeam = control?.mode === 'confusion';
    let best = null, bd = 1e9, taunt = null, td = 1e9, focused = null, fd = 1e9;
    for (const e of this.units) {
      if (!e.alive || e.def.device === 'cover' || e === u || (e.team === u.team) !== sameTeam) continue;
      const d = dist(u, e);
      if (!sameTeam && e.tauntT > 0 && d < td) { td = d; taunt = e; }
      if (!sameTeam && e.focusUntil > this.time && d < fd) { fd = d; focused = e; }
      if (d < bd) { bd = d; best = e; }
    }
    return taunt || focused || best;
  }

  separate() {
    const us = this.units;
    for (let i = 0; i < us.length; i++) {
      const a = us[i]; if (!a.alive) continue;
      for (let j = i + 1; j < us.length; j++) {
        const b = us[j]; if (!b.alive) continue;
        const min = 34 * (a.scale + b.scale) * 0.62 + 12;
        let dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d < min && d > 0.001) {
          const push = (min - d) * 0.5;
          // 이동 중인 쪽이 더 많이 밀림
          const wa = a.moving ? 0.7 : 0.3, wb = b.moving ? 0.7 : 0.3, ws = wa + wb;
          dx /= d; dy /= d;
          a.x -= dx * push * (wa / ws) * 2; a.y -= dy * push * (wa / ws) * 2;
          b.x += dx * push * (wb / ws) * 2; b.y += dy * push * (wb / ws) * 2;
        } else if (d <= 0.001) { a.x += rand() - 0.5; a.y += rand() - 0.5; }
      }
      a.x = clamp(a.x, 30, BOARD_W - 30);
      a.y = clamp(a.y, 30, BOARD_H - 24);
    }
  }

  canCast(u, d, reach) {
    switch (u.skill.type) {
      case 'burst': case 'barrage': case 'blast': case 'snipe': return d <= reach + 10;
      default: return true;
    }
  }

  // ----- 기본 공격 -----
  fire(u) {
    const w = WEAPONS[u.weapon];
    const t = u.target;
    u.atkCd = 1 / this.effAs(u);
    u.recoil = 1;
    const ang = u.aim;
    const mx = u.x + Math.cos(ang) * (w.len + 6), my = u.y - 8 + Math.sin(ang) * (w.len + 6);
    const form = u.attackForm?.until > this.time ? u.attackForm : null;
    const crit = form?.critical === 'always' || rand() < u.crit * this.skillModifier(u, 'crit');
    const total = this.effAtk(u) * (form?.attack ?? 1) * (crit ? this.effCritDamage(u) : 1);
    this.emit('shot', { u, ang, mx, my, weapon: u.weapon, big: false });
    const n = form?.hits || w.pellets;
    const tank = u.def.device === 'tank';
    const targets = form?.angle
      ? [t, ...this.alive(t.team).filter((other) => other !== u && other !== t && dist(u, other) <= u.range * CW + 48
        && Math.cos(Math.atan2(other.y - u.y, other.x - u.x) - ang) >= Math.cos(form.angle * Math.PI / 360))]
      : [t];
    for (const target of targets) {
      for (let i = 0; i < n; i++) {
        const spread = (rand() - 0.5) * 2 * w.spread;
        this.bullets.push({ x: mx, y: my, src: u, tgt: target, dmg: total / n, crit, speed: w.speed * (0.9 + rand() * 0.2), ang: ang + spread,
          ...(tank ? { aoe: CW * 0.9, big: true } : {}),
          weapon: u.weapon, color: w.color, basic: true, jx: (rand() - 0.5) * 22 * (n > 1 ? 1 : 0.3), jy: (rand() - 0.5) * 22 * (n > 1 ? 1 : 0.3), life: 1.2, trail: [] });
      }
    }
    if (u.skill.type !== 'none') u.mana = Math.min(u.manaMax, u.mana + 8 * u.manaGain * this.skillModifier(u, 'manaRate'));
    this.ruleCombat?.enqueue(u, 'afterAttack', t);
  }

  stepBullets(dt) {
    const bs = this.bullets;
    for (let i = bs.length - 1; i >= 0; i--) {
      const b = bs[i];
      b.life -= dt;
      const t = b.tgt;
      let tx = b.x + Math.cos(b.ang) * 100, ty = b.y + Math.sin(b.ang) * 100;
      if (t) { tx = t.x + b.jx; ty = t.y - 10 + b.jy; }
      const dx = tx - b.x, dy = ty - b.y;
      const d = Math.hypot(dx, dy);
      const step = b.speed * dt;
      b.px = b.x; b.py = b.y;
      if (d <= step + 8 || b.life <= 0) {
        b.x = tx; b.y = ty;
        this.bulletHit(b);
        bs.splice(i, 1);
      } else {
        b.x += (dx / d) * step; b.y += (dy / d) * step;
      }
    }
  }

  bulletHit(b) {
    const src = b.src;
    if (b.aoe) {
      this.emit('explosion', { x: b.x, y: b.y, r: b.aoe, big: !!b.big });
      for (const e of this.units) {
        if (!e.alive || e.team === src.team) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) <= b.aoe + 14) this.hurt(src, e, b.dmg, { skill: true, ang: b.ang });
      }
      return;
    }
    const t = b.tgt;
    if (!t || !t.alive) {
      // 빗나간 탄: 근처 적에게 흡수
      this.emit('miss', { x: b.x, y: b.y, ang: b.ang });
      return;
    }
    const dodge = this.skillModifier(t, 'dodge') - this.skillModifier(src, 'accuracy');
    if (b.basic && dodge > 0 && rand() < Math.min(0.8, dodge)) {
      this.emit('miss', { x: b.x, y: b.y, ang: b.ang });
      return;
    }
    const dx = t.x - src.x, dy = t.y - src.y;
    const lengthSquared = dx * dx + dy * dy;
    if (PC_MODE && lengthSquared > 0) {
      const cover = this.units.find((unit) => {
        if (!unit.alive || unit.team !== t.team || unit.def.device !== 'cover') return false;
        const cx = unit.x - src.x, cy = unit.y - src.y;
        const along = (cx * dx + cy * dy) / lengthSquared;
        return along > 0 && along < 1 && Math.hypot(cx - along * dx, cy - along * dy) <= 23;
      });
      if (cover) { this.hurt(src, cover, b.dmg, { crit: b.crit, skill: !b.basic, ang: b.ang }); return; }
    }
    this.hurt(src, t, b.dmg, { crit: b.crit, skill: !b.basic, ang: b.ang, x: b.x, y: b.y });
    if (b.basic && src.skill.type !== 'none') src.mana = Math.min(src.manaMax, src.mana + 0);
  }

  hurt(src, tgt, amount, o = {}) {
    if (!tgt.alive) return;
    const pen = src ? src.pen + this.skillModifier(src, 'pierce') - 1 : 0;
    const defense = tgt.defense * this.skillModifier(tgt, 'defense') * (1 - (o.pierce ?? 0));
    let dmg = amount * (1 - clamp(defense - pen, 0, 0.8)) * this.skillModifier(tgt, 'hurt');
    if (this.fever) dmg *= FEVER_DAMAGE;
    const hx = o.x ?? tgt.x, hy = o.y ?? (tgt.y - 10);
    let shielded = false;
    let absorbed = 0;
    if (tgt.shield > 0) {
      absorbed = Math.min(tgt.shield, dmg);
      tgt.shield -= absorbed; dmg -= absorbed; shielded = true;
      if (PC_MODE) {
        // 겹친 보호막은 합산하지 않는다. 같은 피해만큼 각각 남은 양을 줄인다.
        for (const shield of tgt.shields) shield.amount -= absorbed;
        tgt.shields = tgt.shields.filter((shield) => shield.amount > 0);
      }
      tgt.damageTaken += absorbed;
      this.emit('barrierHit', { u: tgt, x: hx, y: hy, ang: o.ang ?? 0, broke: tgt.shield <= 0 });
      if (tgt.shield <= 0) { tgt.shieldT = 0; tgt.shieldRefund = 0; }
    }
    if (dmg > 0) {
      tgt.hp -= dmg; tgt.hitFlash = 1;
      tgt.damageTaken += dmg;
      if (src) {
        (src.deviceOwner ?? src).damageDealt += dmg;
        if (src.steal) this.heal(src, dmg * src.steal, src);
      }
    }
    if (tgt.skill.type !== 'none') tgt.mana = Math.min(tgt.manaMax, tgt.mana + 4 * tgt.hitMana);
    this.emit('hit', { u: tgt, x: hx, y: hy, dmg, crit: !!o.crit, shielded, skill: !!o.skill, ang: o.ang ?? 0 });
    if (tgt.hp <= 0) this.kill(tgt, src);
    else if (amount > 0) {
      for (const buff of tgt.buffs) {
        if (buff.healOnHit && (dmg > 0 || absorbed > 0)) {
          const before = tgt.hp;
          this.heal(tgt, buff.healOnHit, buff.source);
          if (tgt.hp > before) this.emit('heal', { u: tgt, amt: Math.round(tgt.hp - before), from: buff.source });
        }
      }
      this.ruleCombat?.enqueue(tgt, 'onDamaged', src);
      if (src && !o.ignoreMarks && dmg + absorbed > 0) this.ruleCombat?.recordHit(src, tgt, dmg + absorbed);
    }
  }

  hurtRaw(u, amount) {
    u.hp -= amount;
    if (u.hp <= 0) this.kill(u, null);
  }

  kill(u, src) {
    if (!u.alive) return;
    u.alive = false; u.hp = 0; u.deadT = 0; u.shield = 0;
    if (PC_MODE) u.shields.length = 0;
    if (u.team === 1 && !u.deviceOwner) this.kills++;
    this.emit('death', { u, src });
    if (!u.deviceOwner && src?.team !== u.team) this.ruleCombat?.enqueue(src?.deviceOwner ?? src, 'onKill', u);
  }

  // ----- 스킬 -----
  castSkill(u) {
    const sk = u.skill;
    const p = SKILL_MULT[Math.min(2, u.star - 1)] * u.skillAmp;
    u.mana = 0; u.castT = 0.38; u.castFlash = 1; u.atkCd = Math.max(u.atkCd, 0.3);
    this.emit('cast', { u, name: sk.name });
    const atk = this.effAtk(u);
    const t = u.target;
    switch (sk.type) {
      case 'burst': {
        const w = WEAPONS[u.weapon];
        const mx = u.x + Math.cos(u.aim) * 30, my = u.y - 8 + Math.sin(u.aim) * 30;
        this.emit('shot', { u, ang: u.aim, mx, my, weapon: u.weapon, big: true });
        u.recoil = 1.4;
        this.bullets.push({ x: mx, y: my, src: u, tgt: t, dmg: atk * sk.mult * p * (1 + (u.crit > 0.3 ? 0.15 : 0)), crit: true, speed: 1800, ang: u.aim, weapon: u.weapon,
          color: '#fff6a0', basic: false, big: true, jx: 0, jy: 0, life: 1.2, trail: [] });
        break;
      }
      case 'barrage':
        u.volley = { left: sk.shots, t: 0, interval: sk.shots > 16 ? 0.06 : 0.09, mult: sk.mult * p };
        u.castT = sk.shots * (sk.shots > 16 ? 0.06 : 0.09) + 0.25;
        break;
      case 'blast': {
        const mx = u.x + Math.cos(u.aim) * 30, my = u.y - 8 + Math.sin(u.aim) * 30;
        this.emit('shot', { u, ang: u.aim, mx, my, weapon: u.weapon, big: true });
        u.recoil = 1.5;
        this.bullets.push({ x: mx, y: my, src: u, tgt: t, dmg: atk * sk.mult * p, speed: 900, ang: u.aim, weapon: u.weapon, color: '#ffb347', basic: false,
          aoe: sk.r * 82 + 20, big: true, jx: 0, jy: 0, life: 1.5, trail: [] });
        if (sk.selfPct) this.addShield(u, u.maxHp * sk.selfPct * p, 5, u);
        if (sk.taunt) u.tauntT = sk.taunt;
        break;
      }
      case 'snipe': {
        const ang = u.aim, len = 1500;
        const x1 = u.x + Math.cos(ang) * 24, y1 = u.y - 8 + Math.sin(ang) * 24;
        const x2 = x1 + Math.cos(ang) * len, y2 = y1 + Math.sin(ang) * len;
        this.emit('shot', { u, ang, mx: x1, my: y1, weapon: u.weapon, big: true });
        this.emit('snipe', { x1, y1, x2, y2, w: sk.w * CW, u });
        u.recoil = 1.8;
        const dx = Math.cos(ang), dy = Math.sin(ang);
        const dmg = atk * sk.mult * p;
        for (const e of this.units) {
          if (!e.alive || e.team === u.team) continue;
          const rx = e.x - x1, ry = e.y - y1;
          const along = rx * dx + ry * dy;
          if (along < 0) continue;
          const perp = Math.abs(rx * dy - ry * dx);
          if (perp <= sk.w * CW * 0.5 + 22 * e.scale) this.hurt(u, e, dmg, { skill: true, ang });
        }
        break;
      }
      case 'barrier': {
        const amt = u.maxHp * sk.pct * p + (sk.flat || 0) * p;
        const rr = (sk.r || 0) * 82 + 30;
        for (const a of this.units) {
          if (!a.alive || a.team !== u.team) continue;
          if (a === u || (sk.r > 0 && Math.hypot(a.x - u.x, a.y - u.y) <= rr)) this.addShield(a, a === u ? amt : amt * 0.9, sk.dur, u);
        }
        if (sk.taunt) u.tauntT = sk.taunt;
        break;
      }
      case 'heal': {
        const allies = this.units.filter((a) => a.alive && a.team === u.team).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
        const list = sk.count ? allies.slice(0, sk.count) : allies;
        for (const a of list) {
          const amt = sk.pct ? a.maxHp * sk.pct * p : (sk.amt + atk * sk.atkMult) * p;
          const scaled = this.heal(a, amt, u);
          this.emit('heal', { u: a, amt: Math.round(scaled), from: u });
          if (sk.shield) this.addShield(a, a.maxHp * sk.shield * p, 5, u);
        }
        break;
      }
      case 'buff': {
        const rr = (sk.r || 0) * 82 + 30;
        for (const a of this.units) {
          if (!a.alive || a.team !== u.team) continue;
          const ok = sk.scope === 'self' ? a === u : sk.scope === 'team' ? true : Math.hypot(a.x - u.x, a.y - u.y) <= rr;
          if (!ok) continue;
          a.buffs.push({ as: (sk.as || 0) * Math.min(SKILL_MULT[Math.min(2, u.star - 1)], 1.6), atkp: (sk.atkp || 0) * p, t: sk.dur });
          this.emit('buff', { u: a });
        }
        break;
      }
    }
  }

  heal(u, amt, src = u) {
    const scaled = amt * this.skillModifier(u, 'healTaken') * (this.fever ? FEVER_SUPPORT : 1);
    const before = u.hp;
    u.hp = Math.min(u.maxHp, u.hp + scaled);
    const actual = Math.max(0, u.hp - before);
    if (src && actual > 0) src.healDone += actual;
    return scaled;
  }

  expireShields(unit) {
    if (!unit.shields.length || unit.shields.every((shield) => shield.until > this.time + 1e-8)) return;
    const remaining = [];
    for (const shield of unit.shields) {
      if (shield.until > this.time + 1e-8) {
        remaining.push(shield);
      } else if (shield.refund) {
        const before = unit.hp;
        this.heal(unit, shield.amount * shield.refund / 100, shield.source);
        if (unit.hp > before) this.emit('heal', { u: unit, amt: Math.round(unit.hp - before), from: shield.source });
      }
    }
    unit.shields = remaining;
    updateShieldAmount(unit);
  }

  addShield(u, amt, dur, src = u, refund = 0, { recharge = 0, defense = 0 } = {}) {
    if (this.fever) amt *= FEVER_SUPPORT;
    const prev = u.shield;
    if (PC_MODE) {
      if (!u.alive || amt <= 0) return;
      const tactical = u.shields.find((shield) => shield.recharge);
      if (tactical && !recharge) {
        tactical.amount = Math.min(tactical.max, tactical.amount + tactical.recharge);
      } else {
        if (tactical && tactical.source === src) u.shields = u.shields.filter((shield) => shield !== tactical);
        u.shields.push({
          amount: amt, max: amt, until: this.time + dur, source: src, refund, defense,
          recharge: recharge * (this.fever ? FEVER_SUPPORT : 1),
        });
      }
      updateShieldAmount(u);
    } else {
      u.shield = (prev > 0 ? Math.max(prev, amt) : amt);
      if (refund || amt >= prev) u.shieldRefund = refund;
      u.shieldT = Math.max(u.shieldT, dur);
    }
    if (src && u.shield > prev) src.healDone += (u.shield - prev);
    this.emit('shieldOn', { u });
  }

  stepVolley(u, dt) {
    const v = u.volley;
    v.t -= dt;
    while (v.t <= 0 && v.left > 0) {
      v.t += v.interval; v.left--;
      // 사거리 내 랜덤 적 선택
      const reach = u.range * 82 + 60;
      const cands = this.units.filter((e) => e.alive && e.team !== u.team && dist(u, e) <= reach);
      const tg = cands.length ? cands[(rand() * cands.length) | 0] : u.target;
      if (!tg || !tg.alive) { v.left = 0; break; }
      const ang = Math.atan2(tg.y - u.y, tg.x - u.x);
      u.aim = ang; u.recoil = 1;
      const w = WEAPONS[u.weapon];
      const mx = u.x + Math.cos(ang) * (w.len + 6), my = u.y - 8 + Math.sin(ang) * (w.len + 6);
      this.emit('shot', { u, ang, mx, my, weapon: u.weapon, big: false, volley: true });
      this.bullets.push({ x: mx, y: my, src: u, tgt: tg, dmg: this.effAtk(u) * v.mult, crit: false, speed: w.speed, ang: ang + (rand() - 0.5) * 0.1,
        weapon: u.weapon, color: w.color, basic: false, jx: (rand() - 0.5) * 20, jy: (rand() - 0.5) * 20, life: 1.2, trail: [] });
    }
    if (v.left <= 0) u.volley = null;
  }
}

// 전투 결과 요약
export function summarize(b) {
  return { win: b.winner === 0, survivors: b.survivors, kills: b.kills, time: b.time };
}
