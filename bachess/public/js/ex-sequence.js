// Screen-space effects only. Each warning and impact comes from RuleCombat.
// No visual projectile can acquire targets or apply an additional hit.
import { CW, CH, PC_MODE } from './data.js';
import { ruleAreaCenter, clusterCircles } from './rule-area.js';
import { exPlans } from './ex-plans.js';
import { cell, frames, rows, png } from './ex-atlas.js';

const atlas = PC_MODE && typeof Image !== 'undefined' ? new Image() : null;
if (atlas) atlas.src = png;
const sheets = new Map();
const tau = 2 * Math.PI;
const clamp = (t) => Math.min(1, Math.max(0, t));
const mix = (a, b, t) => a + (b - a) * t;
const point = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
const shift = (a, x, y) => ({ x: a.x + x, y: a.y + y });
const polar = (p, r, a) => shift(p, r * Math.cos(a), r * Math.sin(a));

// Cache one tinted strip per active palette. Keep the alpha of the original
// registered pixels, with white highlights above the primary colour.
export function drawClip(c, fx, color, x, y, t, size) {
  if (!atlas?.naturalWidth || t >= 1 || t < 0) return;
  const key = fx + color;
  if (!sheets.has(key)) {
    const strip = document.createElement('canvas');
    strip.width = frames * cell;
    strip.height = cell;
    const ctx = strip.getContext('2d');
    const copy = () => ctx.drawImage(atlas, 0, rows.indexOf(fx) * cell, strip.width, cell, 0, 0, strip.width, cell);
    copy();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, strip.width, cell);
    ctx.globalCompositeOperation = 'destination-in';
    copy();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.46;
    copy();
    if (sheets.size >= 40) sheets.delete(sheets.keys().next().value);
    sheets.set(key, strip);
  }
  c.save();
  c.globalAlpha *= Math.min(1, 4 * (1 - t));
  c.imageSmoothingEnabled = false;
  c.drawImage(sheets.get(key), Math.floor(t * frames) * cell, 0, cell, cell, x - size / 2, y - size / 2, size, size);
  c.restore();
}
function stroke(c, a, b, color, w) {
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
function ray(c, a, b, color, w) {
  stroke(c, a, b, color + '55', 2 * w);
  stroke(c, a, b, color, w);
  stroke(c, a, b, '#fffbe9', Math.max(1, w * 0.38));
}
function ring(c, p, r, color, w = 2, flat = 1) {
  c.beginPath();
  c.ellipse(p.x, p.y, r, r * flat, 0, 0, tau);
  c.lineWidth = w;
  c.strokeStyle = color;
  c.stroke();
}
function orb(c, p, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(p.x, p.y, r, 0, tau);
  c.fill();
}
function bolt(c, a, b, color, t) {
  let last = a;
  for (let j = 1; j <= 9; j++) {
    const q = point(a, b, j / 9);
    if (j < 9) {
      q.x += 9 * Math.sin(7.7 * j + 30 * t);
      q.y += 9 * Math.cos(5.5 * j + t * 25);
    }
    ray(c, last, q, color, 2.5);
    last = q;
  }
}
function lock(c, p, t, color) {
  const r = 13 + 26 * (1 - t);
  ring(c, p, r, color, 2);
  for (let j = 0; j < 4; j++) {
    const a = t * Math.PI + (j * tau) / 4;
    stroke(c, polar(p, r - 7, a), polar(p, r + 6, a), 'white', 2);
  }
}
function drone(c, p, color, t) {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(0.12 * Math.sin(5 * t));
  c.fillStyle = '#12243d';
  c.fillRect(-16, -7, 32, 14);
  for (const sign of [-1, 1]) {
    c.fillStyle = '#e2f2ff';
    c.fillRect(sign * 15 - 5, -9, 10, 13);
    c.fillStyle = '#355578';
    c.fillRect(sign * 15 - 2, -13, 4, 5);
    c.fillStyle = color;
    c.fillRect(sign * 15 - 12, -14, 24, 2);
    c.fillRect(sign * 15 - 2, 5, 4, 3 + 4 * Math.sin(t * 17) ** 2);
  }
  c.fillStyle = '#98b3ce';
  c.fillRect(-9, -10, 18, 6);
  orb(c, { x: 0, y: 0 }, 4, color);
  c.restore();
}

function object(c, p, style, color, spin) {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(spin);
  const box = (x, y, w, h, fill) => {
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
  };
  const dark = '#152544',
    white = '#fff9df',
    o = { x: 0, y: 0 };
  if (style === 'book' || style === 'ticket') {
    box(-20, -12, 40, 26, dark);
    box(-18, -10, 36, 21, white);
    box(-1, -10, 2, 21, color);
    for (const x of [-15, 4]) for (let j = 0; j < 3; j++) box(x, -6 + j * 5, 11, 2, '#637791');
    if (style === 'ticket') box(8, -15, 6, 28, color);
  } else if (style === 'snack') {
    orb(c, o, 14, dark);
    orb(c, o, 12, '#ffc486');
    orb(c, o, 9, '#ff8e9b');
    orb(c, o, 4, dark);
    for (let j = 0; j < 7; j++) {
      const q = polar(o, 8, (j * tau) / 7);
      box(q.x, q.y, 2, 3, white);
    }
  } else if (style === 'dice') {
    box(-12, -12, 24, 24, dark);
    box(-10, -10, 20, 20, color);
    for (let j = -1; j <= 1; j++) orb(c, { x: j * 6, y: j * 6 }, 2, dark);
  } else if (style === 'bottle') {
    box(-6, -9, 12, 22, '#196f61');
    box(-3, -16, 6, 9, white);
    box(-6, -5, 12, 9, color);
  } else if (style === 'box' || style === 'decoy') {
    box(-19, -16, 38, 31, dark);
    box(-16, -13, 32, 25, white);
    box(-16, -9, 32, 4, color);
    box(-5, -6, 10, 11, dark);
    box(-3, -3, 6, 6, color);
    if (style === 'decoy') {
      box(-9, -23, 18, 8, color);
      box(-1, -27, 2, 6, white);
    }
  } else if (style === 'rocket') {
    box(-6, -19, 12, 31, dark);
    box(-4, -14, 8, 22, white);
    box(-8, -14, 16, 5, color);
    orb(c, { x: 0, y: 9 }, 5, '#fc5c40');
    box(-3, -27, 6, 10, '#ffbd43');
  } else {
    box(-4, -14, 8, 7, dark);
    orb(c, o, 11, dark);
    orb(c, o, 8, color);
    box(-8, -2, 16, 5, dark);
    box(-5, -6, 5, 2, white);
  }
  c.restore();
}

function flight(c, a, b, t, style, color, h) {
  const at = (u) => shift(point(a, b, u), 0, -4 * u * (1 - u) * h);
  const p = at(t);
  for (let j = 5; j > 0; j--)
    stroke(c, at(Math.max(0, t - j * 0.035)), at(Math.max(0, t - (j - 1) * 0.035)), color + '99', 6 - j);
  const angle =
    style === 'rocket' ? Math.atan2(a.x - b.x, b.y - a.y) : style === 'box' || style === 'decoy' ? 0 : t * tau;
  object(c, p, style, color, angle);
}

function support(c, v, plan, p, a, t) {
  const { color, style, fx } = plan;
  const at = shift(p, 0, -20);
  if (style === 'med') drone(c, shift(at, 44 * Math.cos(t * 3), -48 + 9 * Math.sin(t * 3)), color, t);
  else if (style === 'guard') {
    c.save();
    c.translate(at.x, at.y);
    c.beginPath();
    c.moveTo(-27, -17);
    c.lineTo(0, -24);
    c.lineTo(27, -17);
    c.lineTo(23, 10);
    c.lineTo(0, 28);
    c.lineTo(-23, 10);
    c.closePath();
    c.fillStyle = color + '4a';
    c.fill();
    c.strokeStyle = color;
    c.lineWidth = 3;
    c.stroke();
    c.restore();
  } else if (style === 'load') {
    for (let j = 0; j < 3; j++)
      stroke(c, shift(at, 21 + j * 6, -8 - 35 * (1 - t)), shift(at, 21 + j * 6, 4 - 35 * (1 - t)), '#ffda78', 4);
  } else if (style === 'dash') {
    for (let j = 0; j < 5; j++)
      ray(c, shift(at, -67 + 70 * t, j * 6 - 9), shift(at, 15 + 26 * t, j * 6 - 19), color, 2);
  } else if (style === 'scan' || style === 'scope') lock(c, at, t, color);
  else if (['snack', 'ticket', 'book', 'stamp', 'box'].includes(style)) {
    object(c, shift(at, 0, -32 - 28 * (1 - t)), style === 'stamp' ? 'ticket' : style, color, 0.18 * Math.sin(t * tau));
  }
  if (Math.hypot(p.x - a.x, p.y - a.y) > 45) {
    const q = point(a, at, t);
    q.y -= Math.sin(t * Math.PI) * 50;
    orb(c, q, 6, color);
    orb(c, q, 3, 'white');
  }
  ring(c, p, 16 + t * 24, color, 2, 0.5);
  if (!v.warning) drawClip(c, fx, color, at.x, at.y, t, 94);
}

export function drawSequence(c, project, v, t) {
  const { ex, area, warning, phase = 0, selected = [] } = v;
  const plan = exPlans[ex],
    { style, color, fx, shots } = plan;
  const pos = (u) => project(u.x, u.y);
  const p = pos(ruleAreaCenter(area)),
    target = shift(p, 0, -16);
  const origin = project(area.sourceX, area.sourceY);
  const a = shift(origin, 0, -24);
  const enemy = v.team === 'enemy',
    fade = 1 - t;
  const hitFx = v.kinds.includes('heal') ? 'mend' : v.kinds.includes('shield') ? 'ward' : fx;
  const tint = v.kinds.includes('heal') ? '#6affbb' : color;
  const end = (angle, length = area.length) =>
    project(area.x + CW * length * Math.cos(angle), area.y + CH * length * Math.sin(angle));
  const circles = area.shape === 'cluster' ? clusterCircles(area).map(pos) : [p];
  c.lineCap = 'round';
  if (v.pulse) {
    for (const u of selected) {
      const q = pos(u);
      drawClip(c, enemy ? 'flame' : 'mend', tint, q.x, q.y - 18, t, 56);
    }
    return;
  }
  if (!warning) {
    c.globalAlpha *= Math.min(1, 2.8 * fade);
    if (enemy && ['circle', 'cluster'].includes(area.shape)) {
      for (const q of circles) {
        ring(c, q, 10 + Math.sqrt(t) * 41, color, 4 * fade + 0.3, 0.56);
        drawClip(c, fx, color, q.x, q.y - 15, t, area.shape === 'cluster' ? 98 : 138);
      }
    }
    for (const u of selected) {
      const q = pos(u);
      if (area.shape !== 'single' || enemy)
        drawClip(c, hitFx, tint, q.x, q.y - 18, t, area.shape === 'single' ? 96 : 63);
    }
  }
  if (area.shape === 'chain') {
    let last = a;
    selected.forEach((u, j) => {
      const next = shift(pos(u), 0, -18),
        f = warning ? clamp(t * selected.length - j) : 1;
      if (f > 0) {
        const tip = point(last, next, f);
        if (fx === 'shock') bolt(c, last, tip, color, t);
        else ray(c, last, tip, color, warning ? 3 : 4 * fade);
        orb(c, tip, 5, color);
      }
      last = next;
    });
    return;
  }
  if (!enemy) {
    const adjusted =
      phase > 0 && ['salvo', 'fire', 'rail', 'scope', 'fan'].includes(style)
        ? { ...plan, style: 'load', fx: 'boost' }
        : plan;
    support(c, v, adjusted, p, a, t);
    return;
  }
  if (area.shape === 'cross') {
    for (let i = 0; i < 4; i++)
      bolt(c, p, end(area.heading + (i * tau) / 4, area.length * 0.5 * (warning ? t : 1)), color, t);
    return;
  }
  if (area.shape === 'line') {
    const b = shift(end(area.heading), 0, -18);
    if (style === 'bottle' && warning) {
      flight(c, a, b, t, style, color, 82);
      return;
    }
    if (warning) {
      ring(c, a, 8 + 22 * fade, color);
      orb(c, a, 4 + 9 * t, color);
      stroke(c, a, b, color + '9e', 2);
      for (let i = 0; i < 3; i++) orb(c, point(b, a, (t + i / 3) % 1), 3, 'white');
    } else {
      const width = ex === 'toki' && phase === 2 ? 33 : 17;
      ray(c, a, b, color, width * fade ** 2 + 1);
      if (fx === 'shock') bolt(c, a, b, color, t);
      if (fx === 'flame')
        for (let j = 1; j <= 6; j++) {
          const q = point(a, b, j / 7);
          drawClip(c, fx, color, q.x, q.y, t, 72);
        }
    }
    return;
  }
  if (area.shape === 'cone') {
    const half = (area.angle * Math.PI) / 360;
    if (style === 'guard') support(c, v, plan, p, a, t);
    if (style === 'ricochet') ray(c, shift(a, Math.sin((phase + t) * 3) * 19, -18), target, color, 4);
    const start = shift(p, 0, -16);
    // Keep the muzzle and the sweep connected even for cones wider than the board.
    if (warning) ray(c, start, shift(end(area.heading + half * (2 * t - 1)), 0, -16), color, 3);
    const count = warning ? Math.max(2, Math.round(shots * t)) : shots;
    for (let i = 0; i < count; i++) {
      const angle = area.heading + half * ((2 * i) / (shots - 1) - 1);
      const q = shift(end(angle), 0, -16);
      const u = warning ? clamp(t * 1.4 - (i / shots) * 0.45) : 1;
      const head = point(start, q, u);
      if (style === 'fire') drawClip(c, 'flame', color, head.x, head.y, warning ? t * 0.45 : 0.45 + t * 0.55, 95);
      else {
        stroke(c, start, head, color + '60', 1.6);
        ray(c, point(start, q, Math.max(0, u - 0.19 - 0.1 * (i % 2))), head, color, warning ? 3 : 3 * fade + 0.1);
      }
    }
    orb(c, start, 6 + 5 * Math.sin(10 * t) ** 2, color);
    return;
  }
  if (style === 'wave' || style === 'guard') {
    for (let i = 0; i < 3; i++) ring(c, p, (8 + area.radius * 70) * ((t + i / 3) % 1), color, 2, 0.57);
    return;
  }
  if (style === 'drone') {
    const q = shift(a, 60 + (v.pixel ? phase % 4 : phase) * 11, -62 - 13 * Math.sin((phase + t) * 1.7));
    if (warning || phase === 3) drone(c, q, color, t);
    if (warning) ray(c, point(q, target, Math.max(0, t - 0.28)), point(q, target, t), color, 5);
    return;
  }
  if (!warning) {
    if (style === 'meteor' && (!v.pixel || phase === 10)) {
      const q = shift(target, 0, -125 * fade ** 5);
      ray(c, shift(q, -30, -115 * fade), q, color, 14 * fade + 1);
      drawClip(c, 'nova', color, q.x, q.y, t, 165);
    }
    if (style === 'bloom') ring(c, target, 21 + t * 20, color, 2);
    return;
  }
  if (['hail', 'mine', 'firework', 'meteor'].includes(style)) {
    const n = circles.length > 1 ? circles.length : shots;
    for (let j = 0; j < n; j++) {
      const q = circles.length > 1 ? circles[j] : polar(p, (1 - (j % 2) * 0.35) * (j ? 28 : 0), (j * tau) / n);
      const u = clamp(t * (1 + j * 0.05) - j * 0.05);
      if (style === 'mine') flight(c, a, q, u, style, color, 65 + 16 * j);
      else if (style === 'firework') flight(c, a, q, u, 'rocket', 108 + j * 5);
      else {
        const top = shift(q, (j % 2 ? 1 : -1) * (55 + j * 4), -180);
        const tip = point(top, q, u * u);
        ray(c, point(top, q, Math.max(0, u * u - 0.23)), tip, color, style === 'meteor' ? 8 : 5);
        orb(c, tip, style === 'meteor' ? 8 : 5, '#fff8cd');
      }
    }
  } else if (['lob', 'rocket', 'dice', 'decoy'].includes(style)) {
    flight(c, style === 'decoy' ? shift(p, 0, -170) : a, p, t, style, color, style === 'rocket' ? 0 : 77);
  } else if (['swing', 'quake', 'leap'].includes(style)) {
    const q = shift(point(a, p, t), 0, -Math.sin(t * Math.PI) * 95);
    ray(c, shift(q, -21, -17), q, color, 7);
    if (style === 'swing') stroke(c, a, polar(a, 55, -Math.PI + t * 3), color, 9);
    if (style === 'quake') for (let j = 0; j < 5; j++) bolt(c, p, polar(p, 55 * t, (j * tau) / 5), color, t);
  } else if (['scan', 'scope', 'pen', 'bloom'].includes(style)) {
    lock(c, target, t, color);
    if (style === 'bloom') drawClip(c, 'petal', color, target.x, target.y, 1 - t, 120);
    if (style === 'pen') stroke(c, shift(target, 8, -5), shift(target, 33, -37), color, 6);
    if (style === 'scan') stroke(c, shift(target, -29, 24 - 48 * t), shift(target, 29, 24 - 48 * t), color, 3);
    else ray(c, a, point(a, target, t), color, 2 + t * 2);
  } else if (style === 'rail') {
    ray(c, a, point(a, target, t), color, 9 * t + 2);
    bolt(c, a, point(a, target, t), color, t);
  } else {
    for (let j = 0; j < (v.pixel ? 1 : shots); j++) {
      const u = clamp(t * 1.7 - (j * 0.7) / shots);
      const start = shift(a, (j % 2 ? 1 : -1) * (style === 'twin' ? 23 : 7), 0);
      ray(c, point(start, target, Math.max(0, u - 0.24)), point(start, target, u), color, 4);
    }
  }
}
