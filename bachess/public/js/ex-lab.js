import { BOARD_H, BOARD_W, PC_MODE, DEFAULT_UNITS } from './data.js';
import { drills, training, formation } from './ex-lab-battle.js';
import { drawExAction, drawExArea, drawShield, drawStatus, exColor } from './ex-effects.js';
import { drawArena, drawDrone, project, world } from './ex-lab-stage.js';

const $ = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas'),
  c = canvas.getContext('2d');
const icons = {
  yuuka: 'M20 3 34 9V19Q34 29 20 37Q6 29 6 19V9Z M20 9V29 M12 13 28 23 M28 13 12 23',
  aru: 'M20 2V13M20 27V38M2 20H13M27 20H38M20 6A14 14 0 1 0 20.01 6 M20 16A4 4 0 1 0 20.01 16',
  hibiki: 'M9 5V16M20 2V13M31 5V16 M5 22 9 28 13 22 9 16Z M16 19 20 25 24 19 20 13Z M27 22 31 28 35 22 31 16Z M5 34H35',
  alice: 'M3 32 18 17 15 11 30 10 37 3 30 17 29 24 23 22 8 37ZM9 23 3 12 14 15M18 31 28 36 26 27',
  serina: 'M5 12H35V33H5Z M13 12V6H27V12 M20 16V29 M13.5 22.5H26.5',
};
const defs = Object.fromEntries(DEFAULT_UNITS.map((u) => [u.key, u]));
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let key = 'hibiki',
  star = 1,
  points,
  sim,
  playing = !motion.matches,
  carry = 0,
  drag = null;
const floor = document.createElement('canvas');
floor.width = canvas.width;
floor.height = canvas.height;
drawArena(floor.getContext('2d'));

function play(value) {
  playing = value;
  $('play').textContent = value ? 'Ⅱ' : '▶';
  $('play').setAttribute('aria-label', value ? '일시정지' : '재생');
}
function fresh() {
  return training(key, star, points, $('debuff').checked, $('break').checked);
}
function reset(resume = true) {
  sim = fresh();
  sim.step();
  carry = 0;
  $('seek').max = sim.last;
  // Preflight the same deterministic scenario so the markers also reflect misses.
  const preview = fresh();
  while (preview.frame < preview.last) preview.step();
  $('ticks').replaceChildren(
    ...[...preview.events, ...preview.shots].map((frame) => {
      const tick = document.createElement('i');
      if (preview.shots.includes(frame)) tick.className = 'incoming';
      tick.style.left = (100 * (frame - 1)) / (sim.last - 1) + '%';
      return tick;
    })
  );
  play(resume);
  render();
}
function select(id) {
  key = id;
  points = formation(key);
  $('title').textContent = defs[key].skill.name;
  $('kind').textContent = drills[key].label;
  $('desc').textContent = drills[key].detail;
  $('breaker').hidden = key !== 'yuuka';
  for (const b of $('roster').children) b.setAttribute('aria-pressed', b.dataset.key === key);
  reset(!motion.matches);
}
function frameText(text, x, y, color, size = 14) {
  c.font = '900 ' + size + 'px sans-serif';
  c.textAlign = 'center';
  c.lineJoin = 'round';
  c.lineWidth = 4;
  c.strokeStyle = '#102037';
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}
function render() {
  c.setTransform(2, 0, 0, 2, 0, 0);
  c.drawImage(floor, 0, 0, 840, 510);
  const { battle, caster, frame, last, visuals, log } = sim;
  const now = frame / 60,
    still = motion.matches;
  const active = visuals.filter((v) => frame - v.start < v.max * 60);
  const age = (v) => (frame - v.start) / (60 * v.max);
  c.save();
  c.beginPath();
  [
    [0, 0],
    [BOARD_W, 0],
    [BOARD_W, BOARD_H],
    [0, BOARD_H],
  ].forEach(([x, y], i) => {
    const p = project(x, y);
    if (i) c.lineTo(p.x, p.y);
    else c.moveTo(p.x, p.y);
  });
  c.closePath();
  c.clip();
  for (const v of visuals) {
    if (!v.warning) continue;
    const done = age(v) >= 1;
    if (!done || $('pin').checked) drawExArea(c, project, v, still ? 0.5 : Math.min(1, age(v)), done);
  }
  c.restore();
  const sorted = [...sim.units].sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const p = project(u.x, u.y);
    drawDrone(c, p, u, u === caster ? key : null, still ? 0 : now);
    if (u.shield > 0) drawShield(c, p.x, p.y - 21, 43, still ? 0 : now);
  }
  if ($('effects').checked) {
    for (const v of active) drawExAction(c, project, v, age(v), still);
    if (key === 'yuuka') {
      const a = project(sim.units[2].x, sim.units[2].y),
        b = project(caster.x, caster.y);
      for (const hit of sim.shots) {
        const t = (frame - hit + 12) / 12;
        if (t >= 0 && t <= 1) {
          c.beginPath();
          c.moveTo(a.x + (b.x - a.x) * (t - 0.1), a.y - 20 + (b.y - a.y) * (t - 0.1));
          c.lineTo(a.x + (b.x - a.x) * t, a.y - 20 + (b.y - a.y) * t);
          c.strokeStyle = '#ff9c62';
          c.lineWidth = 5;
          c.stroke();
        }
        if (t > 1 && t < 2) {
          c.globalAlpha = 2 - t;
          c.strokeStyle = '#8afaff';
          c.lineWidth = 3;
          c.beginPath();
          c.arc(b.x, b.y - 21, 40 * t, hit === 171 ? 0 : 3.9, hit === 171 ? Math.PI * 2 : 5.55);
          c.stroke();
          c.globalAlpha = 1;
        }
      }
    }
  }
  for (const u of sorted) {
    const p = project(u.x, u.y);
    c.fillStyle = '#001426';
    c.fillRect(p.x - 28, p.y + 7, 56, 7);
    c.fillStyle = u.team ? '#ff7c79' : '#42eac0';
    c.fillRect(p.x - 27, p.y + 8, 54 * Math.max(0, u.hp / u.maxHp), 5);
    if (u.shield > 0) {
      c.fillStyle = '#85f8ff';
      c.fillRect(p.x - 27, p.y + 5, 54 * Math.min(u.shield / u.maxHp, 1), 3);
    }
    if ($('status').checked) drawStatus(c, battle, u, p.x, p.y - 64);
    if (u === caster || (key === 'serina' && !u.team))
      frameText(u === caster ? defs[key].name : Math.round(u.hp) + ' / ' + u.maxHp, p.x, p.y + 29, '#e6faff', 12);
    const changes = log.filter((e) => e.unit === u && frame - e.at < 48);
    changes.forEach((e, i) => {
      const t = (frame - e.at) / 48;
      c.globalAlpha = Math.min(1, 3 * (1 - t));
      const [prefix, color] = {
        피해: ['−', '#fff0ae'],
        흡수: ['흡수 ', '#adfaff'],
        보호막: ['+', '#74eaff'],
        회복: ['+', '#72ffc2'],
      }[e.name];
      // Keep damage away from the beam, the next row's bars and shield badges.
      const side =
        u === caster && key === 'yuuka' ? (p.x > 716 ? -85 : 85) : e.name === '피해' ? (p.x > 420 ? 40 : -40) : 0;
      frameText(prefix + e.amount, p.x + side, p.y - 42 - (still ? 0 : t * 25) - i * 17, color, 18);
      c.globalAlpha = 1;
    });
  }
  $('clock').textContent = now.toFixed(2) + ' / ' + (last / 60).toFixed(2) + 's';
  $('seek').value = frame;
  $('stage').textContent = !visuals.length
    ? '사거리 밖'
    : active.some((v) => v.warning)
      ? sim.events.length
        ? '연속 시전'
        : '범위 예고'
      : caster.shield > 0
        ? '보호막 유지'
        : active.length
          ? '효과 발동'
          : key === 'yuuka'
            ? caster.hp < caster.maxHp
              ? '보호막 파괴'
              : '보호막 만료'
            : '시전 완료';
  const hits = log.filter((e) => e.name === '피해');
  const total = Math.round(caster.damageDealt);
  $('result').textContent =
    key === 'yuuka'
      ? '잔여 보호막 ' +
        Math.ceil(caster.shield) +
        '  ·  흡수 ' +
        log.filter((e) => e.name === '흡수').reduce((a, b) => a + b.amount, 0)
      : key === 'serina'
        ? '회복량 +' + (log.find((e) => e.name === '회복')?.amount ?? 0)
        : new Set(hits.map((e) => e.unit)).size + '명 적중  ·  ' + hits.length + '회  ·  피해 ' + total;
}
function animate(time) {
  if (playing) {
    carry += Math.min(100, time - previous) * 0.06 * Number($('rate').value);
    if (carry >= 1) {
      while (carry >= 1) {
        carry--;
        if (sim.frame >= sim.last) {
          if (!$('repeat').checked) {
            play(false);
            break;
          }
          sim = fresh();
        }
        sim.step();
      }
      render();
    }
  }
  previous = time;
  requestAnimationFrame(animate);
}
function seek(frame) {
  play(false);
  carry = 0;
  if (frame < sim.frame) sim = fresh();
  while (sim.frame < frame) sim.step();
  render();
}
function setup() {
  for (const id of Object.keys(drills)) {
    const b = document.createElement('button');
    b.dataset.key = id;
    b.style.setProperty('--ink', exColor[id]);
    b.innerHTML =
      '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
      icons[id] +
      '"/></svg><span><b></b><small></small></span>';
    b.querySelector('b').textContent = defs[id].name;
    b.querySelector('small').textContent = defs[id].skill.name;
    b.onclick = () => select(id);
    $('roster').append(b);
  }
  for (const b of $('stars').children) {
    b.setAttribute('aria-label', b.dataset.star + '성');
    b.onclick = () => {
      star = Number(b.dataset.star);
      for (const item of $('stars').children) item.setAttribute('aria-pressed', item === b);
      reset();
    };
  }
  $('play').onclick = () => (sim.frame >= sim.last ? reset() : play(!playing));
  $('again').onclick = () => reset();
  $('seek').oninput = () => seek(Number($('seek').value));
  $('reset').onclick = () => {
    points = formation(key);
    reset();
  };
  for (const name of ['status', 'effects', 'pin']) $(name).onchange = render;
  for (const name of ['break', 'debuff']) $(name).onchange = () => reset();
  const xy = (e) => ({ x: (e.offsetX * 840) / canvas.clientWidth, y: (e.offsetY * 510) / canvas.clientHeight });
  canvas.onpointerdown = (e) => {
    const p = xy(e);
    const i = sim.units.findIndex((u) => {
      const q = project(u.x, u.y);
      return Math.hypot(p.x - q.x, p.y - q.y + 20) < 34;
    });
    if (i < 0) return;
    canvas.setPointerCapture(e.pointerId);
    drag = { i, original: points[i], p };
    play(false);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const { original, i, p } = drag;
    const q = project(original.x, original.y),
      m = xy(e);
    const next = world(q.x + m.x - p.x, q.y + m.y - p.y);
    if (points.some((a, j) => i !== j && Math.hypot(a.x - next.x, a.y - next.y) < 70)) return;
    points[i] = next;
    sim = fresh();
    sim.step();
    render();
  };
  canvas.onlostpointercapture = () => {
    if (drag) {
      drag = null;
      reset(!motion.matches);
    }
  };
  select('hibiki');
  requestAnimationFrame(animate);
}
let previous = performance.now();
if (PC_MODE) setup();
else document.querySelector('main').textContent = 'PC에서 마우스로 사용할 수 있는 훈련장입니다.';
