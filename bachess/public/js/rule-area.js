import { CW, CH } from './data.js';

export function distanceInCells(a, b) {
  return Math.hypot((a.x - b.x) / CW, (a.y - b.y) / CH);
}

export function headingInCells(from, to) {
  return Math.atan2((to.y - from.y) / CH, (to.x - from.x) / CW);
}

export function withinRuleArea(area, unit) {
  if (area.shape === 'single') return area.unit === unit;
  const x = (unit.x - area.x) / CW;
  const y = (unit.y - area.y) / CH;
  if (area.shape === 'circle') return Math.hypot(x, y) <= area.radius + 1e-9;
  const cos = Math.cos(area.heading), sin = Math.sin(area.heading);
  const forward = x * cos + y * sin;
  const side = y * cos - x * sin;
  if (area.shape === 'line') return forward >= -1e-9 && forward <= area.length + 1e-9 && Math.abs(side) <= area.width / 2 + 1e-9;
  return Math.hypot(x, y) <= area.length + 1e-9 && Math.abs(Math.atan2(side, forward)) <= area.angle * Math.PI / 360 + 1e-9;
}

export function ruleAreaCenter(area) {
  return area.shape === 'single' && area.unit ? area.unit : area;
}

export function ruleAreaOutline(area) {
  const { x, y } = ruleAreaCenter(area);
  const toWorld = (dx, dy) => ({ x: x + dx * CW, y: y + dy * CH });
  if (area.shape === 'line') {
    const cos = Math.cos(area.heading), sin = Math.sin(area.heading);
    const half = area.width / 2;
    return [[0, -half], [area.length, -half], [area.length, half], [0, half]]
      .map(([forward, side]) => toWorld(forward * cos - side * sin, forward * sin + side * cos));
  }
  const cone = area.shape === 'cone';
  const radius = area.shape === 'single' ? 0.48 : cone ? area.length : area.radius;
  const spread = cone ? area.angle * Math.PI / 180 : 2 * Math.PI;
  const middle = cone ? area.heading : 0;
  const points = Array.from({ length: 33 }, (_, i) => {
    const angle = middle + spread * (i / 32 - 0.5);
    return toWorld(Math.cos(angle) * radius, Math.sin(angle) * radius);
  });
  return cone ? [toWorld(0, 0), ...points] : points;
}
