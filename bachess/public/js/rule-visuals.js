import { CW, CH } from './data.js';
import { ruleAreaCenter, ruleAreaOutlines } from './rule-area.js';

const TAU = Math.PI * 2;

function stroke(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
  ctx.stroke();
}

function trajectory(area, project, origin) {
  if (area.shape === 'line') {
    return [origin, project(area.x + Math.cos(area.heading) * area.length * CW, area.y + Math.sin(area.heading) * area.length * CH)];
  }
  return [project(area.sourceX ?? area.x, area.sourceY ?? area.y), origin];
}

function drawMotif(ctx, project, area, origin, layer, t) {
  const { kind, size } = layer;
  if (kind === 'beam' || kind === 'dash' || kind === 'electric') {
    const [from, to] = trajectory(area, project, origin);
    ctx.lineCap = 'round';
    if (kind === 'electric') {
      const points = [from];
      for (let i = 1; i < 7; i++) {
        points.push({
          x: from.x + (to.x - from.x) * i / 7,
          y: from.y + (to.y - from.y) * i / 7 + (i % 2 ? 1 : -1) * (10 - 5 * t) * size,
        });
      }
      ctx.lineWidth = 3 * size;
      stroke(ctx, [...points, to]);
    } else {
      ctx.lineWidth = (kind === 'beam' ? 16 : 5) * size * (1 - 0.6 * t);
      stroke(ctx, [from, to]);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth /= kind === 'beam' ? 4 : 2;
      stroke(ctx, [from, to]);
    }
  } else if (kind === 'salvo' || kind === 'smoke') {
    for (const outline of ruleAreaOutlines(area)) {
      const samples = kind === 'salvo' ? 5 : 8;
      for (let i = 0; i < samples; i++) {
        const at = outline[Math.floor(i * outline.length / samples)];
        const point = project(at.x, at.y);
        ctx.beginPath();
        ctx.arc(point.x, point.y - (kind === 'salvo' ? (1 - t) * 45 : t * 18), (5 + t * 13) * size, 0, TAU);
        if (kind === 'smoke') ctx.fill(); else ctx.stroke();
      }
    }
  } else if (kind === 'heal' || kind === 'shield' || kind === 'mark') {
    const radius = (kind === 'mark' ? 18 : 16 + t * 16) * size;
    ctx.lineWidth = 2 * size;
    ctx.beginPath();
    ctx.ellipse(origin.x, origin.y - 6, radius, radius * (kind === 'shield' ? 0.86 : 0.65), 0, 0, TAU);
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2;
      const x = origin.x + Math.cos(angle) * radius;
      const y = origin.y - 6 + Math.sin(angle) * radius * 0.65;
      const arm = 4 * size;
      if (kind !== 'shield') {
        ctx.fillRect(x - arm, y - size, arm * 2, 2 * size);
        ctx.fillRect(x - size, y - arm, 2 * size, arm * 2);
      }
    }
  }
}

export function ruleVisualDuration(layer, warningTime) {
  if (warningTime === undefined) return layer.duration;
  return layer.kind === 'field' ? warningTime : Math.min(warningTime, layer.duration);
}

export function drawRuleVisual(ctx, project, area, layer, progress, { warning = false, staticMotion = false } = {}) {
  const center = ruleAreaCenter(area);
  const origin = project(center.x, center.y);
  const size = layer.size;
  const opacity = layer.opacity / 100;
  const t = staticMotion ? 0.4 : progress;
  ctx.save();
  ctx.strokeStyle = ctx.fillStyle = layer.color;

  if (layer.kind === 'field') {
    const alpha = warning ? 1 : 1 - progress;
    for (const outline of ruleAreaOutlines(area)) {
      const points = outline.map((point) => project(point.x, point.y));
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
      ctx.closePath();
      ctx.globalAlpha = opacity * alpha * (0.14 + (warning ? 0.16 * t : 0.22));
      ctx.fill();
      ctx.globalAlpha = opacity * alpha;
      ctx.lineWidth = 2 * size;
      ctx.stroke();
    }
  } else {
    ctx.globalAlpha = opacity * (warning ? 0.9 : 1 - progress);
    if (layer.kind === 'ring') {
      ctx.beginPath();
      ctx.ellipse(origin.x, origin.y, (12 + 58 * t) * size, (6 + 25 * t) * size, 0, 0, TAU);
      ctx.lineWidth = (1 + 3 * (1 - t)) * size;
      ctx.stroke();
    } else if (layer.kind === 'flash') {
      const radius = (12 + 36 * t) * size;
      const glow = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, radius);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.28, layer.color);
      glow.addColorStop(1, layer.color + '00');
      ctx.fillStyle = glow;
      ctx.fillRect(origin.x - radius, origin.y - radius, radius * 2, radius * 2);
    } else if (layer.kind === 'sparks') {
      for (let i = 0; i < 12; i++) {
        const angle = i * TAU / 12;
        const travel = (8 + t * (24 + i % 4 * 10)) * size;
        const x = origin.x + Math.cos(angle) * travel;
        const y = origin.y + Math.sin(angle) * travel * 0.72 - t * 16;
        ctx.beginPath();
        ctx.arc(x, y, (2.5 - 1.3 * t) * size, 0, TAU);
        ctx.fill();
      }
    } else drawMotif(ctx, project, area, origin, layer, t);
  }
  ctx.restore();
}
