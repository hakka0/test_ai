// Both the PC board and the range use world-space combat events. The world
// outline is projected vertex by vertex, including the far end of a rail shot.
import { CW, CH } from './data.js';
import { exPlans } from './ex-plans.js';
import { drawSequence, drawClip } from './ex-sequence.js';
import { clusterCircles, ruleAreaCenter, ruleAreaOutline, withinRuleArea } from './rule-area.js';

export const exColor = {
  ...Object.fromEntries(Object.entries(exPlans).map(([key, plan]) => [key, plan.color])),
  detonation: '#ff6451',
  hibiki: '#ffab43',
  serina: '#4aefac',
};
const tau = 2 * Math.PI;
const clamp = (v) => Math.min(1, Math.max(0, v));
const flash = (c, x, y, r, color) => {
  const a = c.createRadialGradient(x, y, 0, x, y, r);
  a.addColorStop(0, '#ffffffed');
  a.addColorStop(0.22, color + 'd0');
  a.addColorStop(1, color + '00');
  c.fillStyle = a;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
};
function path(c, points, close = false) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (close) c.closePath();
}
function line(c, pts, color, width = 1) {
  path(c, pts);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}
function star(c, x, y, r, color) {
  c.fillStyle = color;
  path(
    c,
    [
      [x, y - r],
      [x + r * 0.2, y - r * 0.2],
      [x + r, y],
      [x + r * 0.2, y + r * 0.2],
      [x, y + r],
      [x - r * 0.2, y + r * 0.2],
      [x - r, y],
      [x - r * 0.2, y - r * 0.2],
    ],
    true
  );
  c.fill();
}
function arc(c, x, y, r, color, width, start = 0, end = tau, scale = 1) {
  c.beginPath();
  c.ellipse(x, y, r, r * scale, 0, start, end);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

export function exVisual(ev) {
  const seconds = exPlans[ev.ex]?.seconds ?? 4;
  const tail = ev.pulse
    ? 0.42
    : ev.ex === 'aru'
      ? 0.27
      : ev.ex === 'alice'
        ? 0.65
        : ev.ex === 'hibiki' || ev.ex === 'detonation'
          ? 0.8
          : Math.min(1, 0.42 + seconds * 0.074);
  const max = ev.previewFor ?? tail;
  return {
    area: ev.area,
    selected: ev.selected,
    team: ev.team,
    kinds: ev.kinds,
    phase: ev.phase,
    immediate: ev.immediate,
    pulse: ev.pulse,
    field: ev.field,
    fieldOwner: ev.fieldOwner,
    fieldStep: ev.fieldStep,
    ex: ev.ex,
    index: ev.index,
    source: ev.source,
    warning: ev.previewFor != null,
    max,
    life: max,
    startedAt: ev.startedAt,
  };
}

// Keep team colours opt-in until the board palette is decided.
// Set boardRangePalette to teamRangeColors to switch the PC board independently.
export const teamRangeColors = ['#44dfff', '#ff667b'];
const boardRangePalette = null;
export function rangeColor(visual, palette = boardRangePalette) {
  return (visual.team === 'enemy' && palette?.[visual.source?.team]) || exColor[visual.ex];
}

export function drawExArea(c, project, visual, t, pinned = false, palette = boardRangePalette) {
  const { area } = visual;
  const color = rangeColor(visual, palette);
  if (area.shape === 'cluster') {
    for (const circle of clusterCircles(area)) drawExArea(c, project, { ...visual, area: circle }, t, pinned, palette);
    return;
  }
  if (area.shape === 'chain' && visual.selected?.length) {
    const points = visual.selected.map((u) => project(u.x, u.y));
    c.save();
    c.setLineDash([6, 4]);
    line(
      c,
      points.map((p) => [p.x, p.y]),
      color,
      2
    );
    c.restore();
    for (const unit of visual.selected)
      drawExArea(c, project, { ...visual, area: { shape: 'single', unit } }, t, pinned, palette);
    return;
  }
  if (visual.field) pinned = true;
  const center = ruleAreaCenter(area);
  const p = project(center.x, center.y);
  const outline = ruleAreaOutline(area).map(({ x, y }) => {
    const point = project(x, y);
    return [point.x, point.y];
  });
  c.save();
  path(c, outline, true);
  c.fillStyle = color + (pinned ? '20' : '40');
  c.fill();
  c.lineWidth = pinned ? 1.4 : 2.4;
  c.strokeStyle = color;
  c.stroke();
  if (!pinned) {
    c.save();
    c.clip();
    c.strokeStyle = color + '52';
    c.lineWidth = 1;
    for (let x = -900; x < 1600; x += 14) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x - 600, 900);
      c.stroke();
    }
    c.restore();
  }
  c.setLineDash([5, 4]);
  c.lineDashOffset = -16 * t;
  c.strokeStyle = '#ffffffbd';
  c.lineWidth = 1;
  path(c, outline, true);
  c.stroke();
  c.setLineDash([]);
  if (['single', 'circle'].includes(area.shape) && !pinned) {
    const radius = Math.abs(outline[0][0] - p.x);
    arc(c, p.x, p.y, radius * 0.87, '#fff', 2, -tau / 4, tau * (t - 0.25), 0.66);
    for (let i = 0; i < 4; i++) {
      const dx = Math.cos((i * tau) / 4),
        dy = Math.sin((i * tau) / 4) * 0.68;
      line(
        c,
        [
          [p.x + dx * (radius - 7), p.y + dy * (radius - 7)],
          [p.x + dx * (radius + 4), p.y + dy * (radius + 4)],
        ],
        '#fff',
        2.5
      );
    }
  }
  c.restore();
}

// Local origin is the nose. The clock runs backwards from each circle's
// impact so the five projectiles have the same flight time at any play speed.
function missile(c, remaining, index, height, still) {
  const fall = still ? 0.38 : remaining / 0.44;
  if (fall >= 1) return;
  const offset = [95, 124, -116, -124, 132][index] ?? 95;
  const rise = Math.min(192, height + 12);
  const x = (u) => offset * u * (0.8 + 0.2 * u);
  const y = (u) => -rise * u * (1.24 - 0.24 * u);
  const scale = 1.08 - 0.26 * fall;
  c.globalAlpha *= clamp((1 - fall) * 6);

  // Sample the same curve behind the exhaust. No random state on replay.
  for (let i = 0; i < 9; i++) {
    const u = fall + (0.28 + i * 0.04) * scale;
    c.beginPath();
    c.arc(x(u) + Math.sin(i * 4 + index) * 3, y(u), 4 + i * 0.94, 0, tau);
    c.fillStyle = `rgba(198,222,240,${(9 - i) * 0.045})`;
    c.fill();
  }
  c.translate(x(fall), y(fall));
  c.rotate(Math.atan2(offset * (0.8 + 0.4 * fall), rise * (1.24 - 0.48 * fall)));
  c.scale(scale, scale);
  c.lineJoin = 'round';
  const part = (points, fill, outline = false) => {
    path(c, points, true);
    c.fillStyle = fill;
    c.fill();
    if (outline) {
      c.lineWidth = 1.8;
      c.strokeStyle = '#0b1830';
      c.stroke();
    }
  };

  const flame = 66 + Math.sin(fall * 37 + index) * 5;
  flash(c, 0, -47, 21, '#ff8725');
  part(
    [
      [-5, -39],
      [-7, -50],
      [-3, -48],
      [0, -flame],
      [4, -51],
      [6, -53],
      [5, -39],
    ],
    '#ff8026'
  );
  part(
    [
      [-4, -40],
      [0, -flame + 5],
      [4, -40],
    ],
    '#ffeba2'
  );
  part(
    [
      [-3, -40],
      [0, -51],
      [3, -40],
    ],
    '#fff'
  );
  for (const side of [-1, 1]) {
    part(
      [
        [4 * side, -25],
        [12 * side, -36],
        [12 * side, -43],
        [4 * side, -39],
      ],
      '#ff4d45',
      true
    );
  }
  part(
    [
      [-5, -36],
      [5, -36],
      [4, -42],
      [-4, -42],
    ],
    '#526a89',
    true
  );
  part(
    [
      [0, 0],
      [-6, -12],
      [-6, -37],
      [6, -37],
      [6, -12],
    ],
    '#f4fbff',
    true
  );
  part(
    [
      [2, -12],
      [2, -36],
      [5, -36],
      [5, -12],
    ],
    '#98b2c9'
  );
  part(
    [
      [0, 0],
      [-6, -12],
      [6, -12],
    ],
    '#ff493d',
    true
  );
  c.fillStyle = '#233451';
  c.fillRect(-6, -32, 12, 6);
  c.fillStyle = '#ffbd41';
  c.fillRect(-6, -31, 12, 3);
  c.fillStyle = '#ffffff';
  c.fillRect(-4, -25, 2, 10);
}

function explosion(c, color, t, index) {
  const q = Math.sqrt(t),
    r = 12 + 54 * q;
  c.globalAlpha *= 1 - t * t;
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7 + index;
    c.fillStyle = i % 2 ? '#513f51bb' : '#302c42af';
    c.beginPath();
    c.arc(r * 0.56 * Math.cos(a), r * 0.3 * Math.sin(a) - t * 42, (9 + 13 * t) * (1 - 0.4 * t), 0, tau);
    c.fill();
  }
  arc(c, 0, 0, r, color, 5 * (1 - t) + 0.3, 0, tau, 0.55);
  arc(c, 0, -3, r * 0.9, '#fff8c9', 2, 0, tau, 0.55);
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16 + index * 0.43;
    const dx = Math.cos(a),
      dy = Math.sin(a) * 0.76;
    const reach = (0.65 + ((i * 13) % 7) * 0.1) * r;
    const x = dx * reach,
      y = dy * reach - 18 * q;
    line(
      c,
      [
        [x - dx * (1 - t) * 19, y - dy * (1 - t) * 19],
        [x, y],
      ],
      i % 3 ? '#ffcf62' : '#fff9dc',
      (i % 3) + 1
    );
    c.fillStyle = color;
    c.fillRect(Math.round(x), Math.round(y), 3, 3);
  }
  const f = 1 - t;
  for (const [size, ink] of [
    [49, color],
    [34, '#ffce47'],
    [22, '#ffffdc'],
  ]) {
    const pts = Array.from({ length: 20 }, (_, i) => {
      const a = (i * tau) / 20 + index;
      const len = (i % 2 ? 0.46 : 1) * size * f;
      return [Math.cos(a) * len, Math.sin(a) * len - 13 - 24 * t];
    });
    path(c, pts, true);
    c.fillStyle = ink;
    c.fill();
  }
  flash(c, 0, -15, 54 * f + 1, '#ffcf58');
}

function rail(c, project, area, p, t, warning) {
  const end = project(
    area.x + CW * area.length * Math.cos(area.heading),
    area.y + CH * area.length * Math.sin(area.heading)
  );
  const dx = end.x - p.x,
    dy = end.y - p.y,
    len = Math.hypot(dx, dy);
  c.rotate(Math.atan2(dy, dx));
  if (warning) {
    line(
      c,
      [
        [0, 0],
        [len, 0],
      ],
      '#dffbff',
      1.5
    );
    for (let i = 0; i < 3; i++) {
      let r = 42 * (1 - ((t + i / 3) % 1));
      arc(c, 0, 0, r, '#95faff', 2);
    }
    flash(c, 0, 0, 12 + t * 35, '#169fff');
    star(c, 0, 0, 8 + t * 17, '#fff');
    return;
  }
  const k = (1 - t) ** 1.6;
  c.globalAlpha *= 1 - t * t;
  for (const [w, ink] of [
    [76, '#3475ff50'],
    [55, '#216bffc0'],
    [35, '#23cdff'],
    [23, '#a1ffff'],
    [12, '#ffffff'],
  ]) {
    line(
      c,
      [
        [0, 0],
        [len, 0],
      ],
      ink,
      w * k + 1
    );
  }
  for (let i = 0; i < 23; i++) {
    const x = (t * len + i * 67) % len,
      y = (i % 2 ? -1 : 1) * (10 + (i % 6) * 4) * k;
    line(
      c,
      [
        [x, y],
        [Math.min(x + 12 + (i % 5) * 10, len), y],
      ],
      '#eaffff',
      1.8
    );
  }
  flash(c, 0, 0, 55 * k + 2, '#93f5ff');
  star(c, 0, 0, 49 * k, 'white');
}

function aid(c, t, warning) {
  if (warning) {
    c.translate(0, -7 - 92 * (1 - t) ** 2);
    line(
      c,
      [
        [-9, -13],
        [-6, -20],
        [6, -20],
        [9, -13],
      ],
      '#bcffe9',
      3
    );
    c.fillStyle = '#145560';
    c.fillRect(-18, -14, 36, 27);
    c.fillStyle = '#e9fffa';
    c.fillRect(-16, -12, 32, 21);
    c.fillStyle = '#07ac83';
    c.fillRect(-3, -10, 6, 17);
    c.fillRect(-9, -5, 18, 6);
    return;
  }
  c.globalAlpha *= 1 - t * t;
  flash(c, 0, -16, 48, '#18fcab');
  arc(c, 0, 0, 20 + t * 30, '#aaffd6', 2, 0, tau, 0.55);
  for (let i = 0; i < 9; i++) {
    const x = 31 * Math.sin(i * 7),
      y = 6 - ((i * 0.17 + t) % 1) * 80;
    c.fillStyle = i % 2 ? '#efffff' : '#60ffc3';
    c.fillRect(x - 5, y - 1.5, 10, 3);
    c.fillRect(x - 1.5, y - 5, 3, 10);
  }
}

export function drawExAction(c, project, visual, progress, staticMotion = false) {
  if (visual.field) return;
  const { area, ex, warning, index } = visual,
    center = ruleAreaCenter(area),
    p = project(center.x, center.y);
  const t = staticMotion ? 0.45 : clamp(progress);
  const color = exColor[ex];
  c.save();
  if (exPlans[ex] && !['alice', 'aru', 'yuuka'].includes(ex)) {
    drawSequence(c, project, visual, t);
    c.restore();
    return;
  }
  if (!warning && exPlans[ex]) drawClip(c, exPlans[ex].fx, color, p.x, p.y - 18, t, 84);
  c.translate(p.x, p.y);
  if (ex === 'alice') rail(c, project, area, p, t, warning);
  else if (ex === 'serina') aid(c, t, warning);
  else if (ex === 'yuuka') {
    if (!warning) c.globalAlpha *= 1 - t;
    for (let i = 0; i < 3; i++) {
      const a = t * 3 + (i * tau) / 3;
      arc(c, 0, 0, 27 + t * 21, color, 3, a, a + 1.67, 0.55);
    }
    for (let i = 0; i < 10; i++) {
      const x = Math.sin(i * 7) * 38,
        y = -((i * 0.13 + t) % 1) * 71;
      c.fillStyle = i % 2 ? 'white' : color;
      c.fillRect(x, y, 4, 6);
    }
  } else if (ex === 'aru') {
    if (warning) {
      const from = project(area.sourceX, area.sourceY);
      const x = from.x - p.x,
        y = from.y - p.y;
      line(
        c,
        [
          [x, y - 19],
          [0, -17],
        ],
        '#ff6689ad',
        1.3
      );
      line(
        c,
        [
          [x * (1 - t), y * (1 - t) - 17],
          [x * (1 - t) * 1.2, y * (1 - t) * 1.2 - 17],
        ],
        '#fff1c8',
        4
      );
      arc(c, 0, -17, 27 - t * 13, '#ff3866', 2.7);
      line(
        c,
        [
          [-25, -17],
          [25, -17],
        ],
        '#fff'
      );
      line(
        c,
        [
          [0, -42],
          [0, 8],
        ],
        '#fff'
      );
    } else {
      c.globalAlpha *= 1 - t;
      flash(c, 0, -15, 38, color);
      star(c, 0, -15, 31, '#fff');
    }
  } else if (warning) {
    if (ex === 'hibiki') {
      missile(c, (1 - t) * visual.max, index, p.y, staticMotion);
    } else {
      arc(c, 0, -10, 27 * (1 - t) + 3, color, 3);
      flash(c, 0, -10, 12 + t * 18, color);
    }
  } else explosion(c, color, t, index);
  c.restore();
}

export function drawShield(c, x, y, r, time) {
  c.save();
  c.translate(x, y);
  const g = c.createRadialGradient(0, 0, r * 0.4, 0, 0, r);
  g.addColorStop(0, '#309fff0c');
  g.addColorStop(0.8, '#26bfff50');
  g.addColorStop(1, '#73ffffc0');
  c.fillStyle = g;
  c.beginPath();
  c.arc(0, 0, r, 0, tau);
  c.fill();
  c.clip();
  c.strokeStyle = '#b1ffff80';
  c.lineWidth = 1;
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const x = i * r * 0.36,
        y = (j + (i % 2) * 0.5) * r * 0.416 + ((time * 0.35) % 1) * r * 0.416;
      if (x * x + y * y < r * r * 0.32) continue;
      path(
        c,
        Array.from({ length: 6 }, (_, n) => [
          x + 0.24 * r * Math.cos((n * tau) / 6),
          y + 0.24 * r * Math.sin((n * tau) / 6),
        ]),
        true
      );
      c.stroke();
    }
  arc(c, 0, 0, r, '#5fffff', 5);
  for (let i = 0; i < 3; i++) arc(c, 0, 0, r - 2, 'white', 2, time + (i * tau) / 3, time + (i * tau) / 3 + 0.61);
  c.restore();
}

const names = {
  attack: '공격',
  speed: '공속',
  range: '사거리',
  defense: '방어',
  crit: '치명',
  critDamage: '치피',
  hurt: '피해',
  skill: '스킬',
  walk: '이속',
  pierce: '관통',
};
export function statuses(battle, u) {
  const list = [];
  const add = (label, remain, good = false) => {
    if (remain > 0) list.push({ label, remain, good });
  };
  const now = battle.time;
  if (u.shield > 0) {
    const shield = u.shields?.find((s) => s.amount === u.shield);
    if (shield) add('보호막 ' + Math.ceil(u.shield), shield.until - now, true);
  }
  add('기절', u.stunT);
  add('도발', u.tauntT, true);
  add('집중', u.focusUntil - now);
  if (u.ruleControl)
    add({ fear: '공포', provoke: '도발', confusion: '혼란' }[u.ruleControl.mode] ?? '제어', u.ruleControl.until - now);
  for (const mark of battle.ruleCombat?.marks.get(u) ?? []) add('표식', mark.until - now);
  for (const aura of battle.ruleCombat?.auras ?? []) {
    if (!aura.source.alive || !withinRuleArea(aura.area, u)) continue;
    const ally = aura.source.team === u.team;
    if (aura.target.team !== (ally ? 'ally' : 'enemy')) continue;
    const { stat, percent } = aura.effect;
    add((names[stat] ?? stat) + (percent > 0 ? '↑' : '↓'), aura.until - now, percent > 0);
  }
  for (const b of u.buffs) {
    if (b.requiresCharge && !u.exCharges) continue;
    if (b.adjust)
      add((names[b.stat] ?? b.stat) + (b.adjust > 0 ? '↑' : '↓'), b.t, b.stat === 'hurt' ? b.adjust < 0 : b.adjust > 0);
    if (b.atkp) add(b.atkp > 0 ? '공격↑' : '공격↓', b.t, b.atkp > 0);
    if (b.as) add(b.as > 0 ? '공속↑' : '공속↓', b.t, b.as > 0);
    if (b.healOnHit) add('피격 회복', b.t, true);
  }
  return list;
}

export function drawStatus(c, battle, u, x, y) {
  const list = statuses(battle, u);
  if (!list.length) return;
  c.save();
  c.font = 'bold 11px sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  list.slice(0, 2).forEach(({ label, remain, good }, i) => {
    const s =
      label +
      ' ' +
      (Math.ceil(remain * 10 - 1e-8) / 10).toFixed(1) +
      '초' +
      (i === 1 && list.length > 2 ? ' +' + (list.length - 2) : '');
    const w = Math.ceil(c.measureText(s).width) + 10,
      top = y - i * 16;
    c.fillStyle = good ? '#083c55' : '#671531';
    c.beginPath();
    c.roundRect(x - w / 2, top - 7, w, 15, 4);
    c.fill();
    c.fillStyle = good ? '#8cffff' : '#ffb9c9';
    c.fillText(s, x, top + 1);
  });
  c.restore();
}
