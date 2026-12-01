import { ruleAreaCenter, ruleAreaOutline } from './rule-area.js';

const TAU = Math.PI * 2;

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
    const points = ruleAreaOutline(area).map((point) => project(point.x, point.y));
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.closePath();
    const alpha = warning ? 1 : 1 - progress;
    ctx.globalAlpha = opacity * alpha * (0.14 + (warning ? 0.16 * t : 0.22));
    ctx.fill();
    ctx.globalAlpha = opacity * alpha;
    ctx.lineWidth = 2 * size;
    ctx.stroke();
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
    }
  }
  ctx.restore();
}
