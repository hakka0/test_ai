// Static training floor and neutral practice machines. The lab uses the same
// board coordinates and hit boxes as Battle, with its own wider camera.
import { exPlans } from './ex-plans.js';
import { BOARD_W, BOARD_H } from './data.js';
import { project as camera, unproject } from './battlefield-view.js';

const far = camera(0, 0),
  near = camera(0, BOARD_H);
const sx = 785 / (BOARD_W - 2 * near.x),
  sy = 408 / (near.y - far.y);

export function project(x, y) {
  const p = camera(x, y);
  return { x: 420 + (p.x - BOARD_W / 2) * sx, y: 50 + (p.y - far.y) * sy };
}
export function world(x, y) {
  return unproject((x - 420) / sx + BOARD_W / 2, (y - 50) / sy + far.y);
}
export function placement(x, y) {
  const safe = (v) => Math.max(0.075, Math.min(0.925, v));
  const p = world(x, y);
  return { x: safe(p.x / BOARD_W) * BOARD_W, y: safe(p.y / BOARD_H) * BOARD_H };
}
function polygon(c, points, fill, stroke, width = 1) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function oval(c, x, y, w, h, fill, stroke, width = 1) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
export function drawArena(c) {
  c.save();
  c.scale(2, 2);
  const bg = c.createRadialGradient(420, 210, 50, 420, 210, 460);
  bg.addColorStop(0, '#274666');
  bg.addColorStop(1, '#08172a');
  c.fillStyle = bg;
  c.fillRect(0, 0, 840, 510);
  c.fillStyle = '#6798b62a';
  for (let x = 0; x < 840; x += 12) for (let y = 0; y < 510; y += 12) c.fillRect(x, y, 1, 1);
  const at = (i, j) => {
    const { x, y } = project((i * BOARD_W) / 8, (j * BOARD_H) / 8);
    return [x, y];
  };
  const tile = (x, y, w, h, fill, stroke, width) =>
    polygon(c, [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)], fill, stroke, width);
  tile(-0.07, -0.09, 8.14, 8.36, '#0d1f32', '#33516b');
  tile(-0.08, -0.12, 8.16, 8.24, '#365878', '#6085a6');
  tile(0, 0, 8, 8, '#102239', '#112a45', 4);
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 8; i++) {
      tile(i + 0.009, j + 0.016, 0.982, 0.968, (i + j) % 2 ? '#233c55' : '#20374e', '#385571');
      tile(i + 0.045, j + 0.08, 0.045, 0.022, '#688bab');
      tile(i + 0.91, j + 0.9, 0.045, 0.022, '#688bab');
      if (i * j > 0) {
        const [x, y] = at(i, j);
        c.fillStyle = '#739dbf';
        c.fillRect(x - 3.5, y - 0.6, 7, 1.2);
        c.fillRect(x - 0.6, y - 3.5, 1.2, 7);
      }
    }
  for (let i = 0; i < 8; i++) {
    for (const j of [0, 8]) {
      c.fillStyle = j ? '#55deff' : '#fa8783';
      const [x, y] = at(i + 0.5, j);
      c.fillRect(x - 19, y - 1, 38, 2);
      c.fillRect(x - 13, y + (j ? 8 : -6), 26, 2);
    }
    tile(-0.07, i + 0.18, 0.031, 0.64, '#73cdf4');
    tile(8.04, i + 0.18, 0.031, 0.64, '#73cdf4');
  }
  for (let i = 0; i < 36; i++) tile(0.06 + i * 0.22, 3.986, 0.12, 0.028, '#78b4cf9c');
  c.textAlign = 'center';
  c.font = 'bold 10px monospace';
  c.fillStyle = '#91b4cb';
  c.fillText('T R A I N I N G    /    0 1', 420, 27);
  for (let i = 0; i < 2; i++) {
    c.save();
    c.translate(i ? 818 : 22, 195);
    c.rotate(i ? Math.PI / 2 : -Math.PI / 2);
    c.fillText('EX   /   RANGE', 0, 0);
    for (let j = 0; j < 7; j++) {
      const x = j * 10 + 57;
      polygon(
        c,
        [
          [x, -8],
          [x + 6, -8],
          [x + 2, 1],
          [x - 4, 1],
        ],
        '#5981a1'
      );
    }
    c.restore();
  }
  c.restore();
}

export function drawDrone(c, p, u, key, now, cast) {
  const enemy = u.team === 1;
  const plan = exPlans[key];
  const edge = '#091a32',
    light = enemy ? '#ff7467' : '#40e8ff',
    chassis = enemy ? '#bbbfd1' : '#d6f1ff';
  c.save();
  c.translate(p.x, p.y);
  c.lineJoin = 'round';
  oval(c, 0, 0, key ? 35 : 25, key ? 9 : 7, '#091526bd', light, 1.6);
  c.translate(0, -3 + Math.sin(now * 4 + u.x) * 1.6);
  if (key) c.scale(1.18, 1.18);
  if (cast?.plan) {
    // Animate the practice machine's suspension and aim around its fixed base.
    const {
      plan: { style, shots },
      t,
      warning,
      phase,
    } = cast;
    const recoil = warning ? -t * 3 : Math.sin(Math.PI * Math.min(1, 5 * t)) * 6;
    const arc = Math.sin(t * Math.PI);
    const side = phase % 2 ? -1 : 1;
    if (['leap', 'swing', 'ricochet'].includes(style)) {
      c.translate(arc * side * 16, -arc * (warning ? 29 : 10));
      c.rotate(arc * side * 0.3);
    } else if (style === 'dash') {
      c.translate(side * 35 * Math.sin(t * 2 * Math.PI) * (1 - t), -10 * arc);
      c.rotate(0.35 * arc);
    } else if (['fan', 'fire', 'salvo', 'twin', 'rail', 'scope'].includes(style)) {
      c.rotate(style === 'fan' && warning ? (t - 0.5) * 0.65 : 0.06 * side * arc);
      c.translate(0, recoil + (warning ? Math.sin(t * shots * Math.PI) * 2 : 0));
    } else {
      c.translate(0, -5 * arc);
      c.rotate(0.08 * arc * side);
    }
  }
  const plate = (points, fill, stroke = edge, width = 1.7) => polygon(c, points, fill, stroke, width);
  for (const s of [-1, 1]) {
    c.save();
    c.scale(s, 1);
    plate(
      [
        [3, -17],
        [13, -17],
        [17, -4],
        [13, 0],
        [6, 0],
      ],
      '#526584'
    );
    c.fillStyle = light;
    c.fillRect(7, -4, 6, 2);
    if ((key === 'alice' || key === 'aru') && s === 1) {
      const length = key === 'alice' ? 57 : 49;
      plate(
        [
          [13, -12],
          [14, -length],
          [22, -length],
          [23, -12],
        ],
        '#90abc4'
      );
      c.fillStyle = key === 'alice' ? light : '#fb6477';
      c.fillRect(16, -length, 3, length - 18);
      c.fillStyle = edge;
      c.fillRect(13, -length, 10, 4);
    }
    plate(
      [
        [11, -24],
        [22, -24],
        [25, -12],
        [21, -7],
        [13, -9],
      ],
      chassis
    );
    c.fillStyle = '#596e8d';
    c.fillRect(16, -18, 7, 4);
    if (plan && !['alice', 'aru', 'yuuka'].includes(key)) {
      const { style, color } = plan;
      const twin = ['twin', 'fan', 'fire'].includes(style);
      if ((s === 1 || twin) && ['scope', 'fan', 'rail', 'salvo', 'fire', 'twin', 'ricochet', 'drone'].includes(style)) {
        c.save();
        c.translate(21, -15);
        const length = style === 'scope' || style === 'rail' ? 39 : 29;
        const sway = cast?.warning ? Math.sin(cast.t * Math.PI) : 0;
        c.rotate(s * (0.27 - 0.34 * sway));
        c.translate(0, cast && !cast.warning ? 5 * Math.max(0, 1 - 5 * cast.t) : 0);
        plate(
          [
            [-4, 0],
            [-4, -length],
            [4, -length],
            [4, 0],
          ],
          '#6789a9'
        );
        c.fillStyle = edge;
        c.fillRect(-6, -length - 2, 12, 7);
        c.fillStyle = color;
        c.fillRect(-2, -length + 6, 4, length - 11);
        c.restore();
      } else if (['guard', 'med', 'wave', 'book', 'box', 'ticket', 'pulse'].includes(style)) {
        plate(
          [
            [15, -27],
            [26, -24],
            [27, -10],
            [20, -5],
            [15, -13],
          ],
          '#425e80',
          color
        );
        c.fillStyle = color;
        c.fillRect(18, -19, 6, 3);
      }
    }
    if (key === 'hibiki' || ['hail', 'firework', 'rocket'].includes(plan?.style)) {
      plate(
        [
          [12, -37],
          [25, -37],
          [29, -21],
          [13, -20],
        ],
        '#5c7292'
      );
      for (let a = 0; a < 2; a++)
        for (let b = 0; b < 2; b++) oval(c, 16 + a * 7 + b, -33 + b * 7, 2.4, 2.4, '#ffbd52', edge);
    }
    if (key === 'yuuka')
      plate(
        [
          [16, -32],
          [29, -25],
          [25, -6],
          [17, -2],
        ],
        '#2670ab',
        light
      );
    c.restore();
  }
  plate(
    [
      [-17, -19],
      [-16, -29],
      [-10, -36],
      [9, -36],
      [16, -29],
      [17, -18],
      [10, -9],
      [-9, -9],
    ],
    chassis
  );
  plate(
    [
      [-13, -28],
      [-9, -34],
      [8, -34],
      [14, -28],
    ],
    '#ffffff',
    null
  );
  plate(
    [
      [-16, -24],
      [16, -24],
      [13, -14],
      [7, -11],
      [-7, -11],
      [-13, -14],
    ],
    '#1b2f4a'
  );
  c.shadowBlur = 7;
  c.shadowColor = light;
  for (const s of [-1, 1])
    polygon(
      c,
      [
        [3 * s, -20],
        [11 * s, -22],
        [9 * s, -17],
        [3 * s, -16],
      ],
      light
    );
  c.shadowBlur = 0;
  c.fillStyle = enemy ? '#f26466' : '#159ac9';
  c.fillRect(-4, -35, 8, 8);
  if (key === 'serina') {
    c.fillStyle = '#fff';
    c.fillRect(-7, -39, 14, 14);
    c.fillStyle = '#00bf91';
    c.fillRect(-5, -34, 10, 4);
    c.fillRect(-2, -37, 4, 10);
  }
  if (u.hitFlash > 0) oval(c, 0, -18, 23, 19, '#ffe8b08a');
  c.restore();
}
