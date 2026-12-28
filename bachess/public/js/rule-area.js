import { CW, CH } from './data.js';

export function distanceInCells(a, b) {
  return Math.hypot((a.x - b.x) / CW, (a.y - b.y) / CH);
}

export function headingInCells(from, to) {
  return Math.atan2((to.y - from.y) / CH, (to.x - from.x) / CW);
}

export function selectRuleChain(start, candidates, radius, limit) {
  if (!candidates.includes(start)) return [];
  const selected = [start];
  const remaining = candidates.filter((unit) => unit !== start);
  while (selected.length < limit) {
    const previous = selected.at(-1);
    remaining.sort((a, b) => distanceInCells(previous, a) - distanceInCells(previous, b) || (a.id ?? 0) - (b.id ?? 0));
    if (!remaining.length || distanceInCells(previous, remaining[0]) > radius) break;
    selected.push(remaining.shift());
  }
  return selected;
}

export function clusterCircles(area) {
  const count = area.count ?? 3;
  const circles = [{ ...area, shape: 'circle' }];
  const spread = area.radius * 1.28;
  for (let i = 1; i < count; i++) {
    const angle = area.heading + Math.PI / 2 + (i - 1) * 2 * Math.PI / (count - 1);
    circles.push({
      shape: 'circle', x: area.x + Math.cos(angle) * spread * CW,
      y: area.y + Math.sin(angle) * spread * CH, radius: area.radius,
    });
  }
  return circles;
}

export function ruleAreaHits(area, unit) {
  return area.shape === 'cluster'
    ? clusterCircles(area).filter((circle) => withinRuleArea(circle, unit)).length
    : Number(withinRuleArea(area, unit));
}

export function withinRuleArea(area, unit) {
  if (area.shape === 'single' || area.shape === 'chain') return area.unit === unit;
  if (area.shape === 'cluster') return clusterCircles(area).some((circle) => withinRuleArea(circle, unit));
  const x = (unit.x - area.x) / CW;
  const y = (unit.y - area.y) / CH;
  if (area.shape === 'circle') return Math.hypot(x, y) <= area.radius + 1e-9;
  const cos = Math.cos(area.heading), sin = Math.sin(area.heading);
  const forward = x * cos + y * sin;
  const side = y * cos - x * sin;
  if (area.shape === 'line') return forward >= -1e-9 && forward <= area.length + 1e-9 && Math.abs(side) <= area.width / 2 + 1e-9;
  if (area.shape === 'cross') {
    const long = area.length / 2 + 1e-9;
    const narrow = area.width / 2 + 1e-9;
    return (Math.abs(forward) <= long && Math.abs(side) <= narrow)
      || (Math.abs(side) <= long && Math.abs(forward) <= narrow);
  }
  return Math.hypot(x, y) <= area.length + 1e-9 && Math.abs(Math.atan2(side, forward)) <= area.angle * Math.PI / 360 + 1e-9;
}

export function ruleAreaCenter(area) {
  return (area.shape === 'single' || area.shape === 'chain') && area.unit ? area.unit : area;
}

export function ruleAreaOutlines(area) {
  return area.shape === 'cluster' ? clusterCircles(area).map(ruleAreaOutline) : [ruleAreaOutline(area)];
}

export function ruleAreaOutline(area) {
  const { x, y } = ruleAreaCenter(area);
  const toWorld = (dx, dy) => ({ x: x + dx * CW, y: y + dy * CH });
  if (area.shape === 'line' || area.shape === 'cross') {
    const cos = Math.cos(area.heading), sin = Math.sin(area.heading);
    const half = area.width / 2;
    const long = area.length / 2;
    const outline = area.shape === 'line' ? [[0, -half], [area.length, -half], [area.length, half], [0, half]]
      : [[-half, -long], [half, -long], [half, -half], [long, -half], [long, half], [half, half],
        [half, long], [-half, long], [-half, half], [-long, half], [-long, -half], [-half, -half]];
    return outline
      .map(([forward, side]) => toWorld(forward * cos - side * sin, forward * sin + side * cos));
  }
  const cone = area.shape === 'cone';
  const radius = area.shape === 'single' || area.shape === 'chain' ? 0.48 : cone ? area.length : area.radius;
  const spread = cone ? area.angle * Math.PI / 180 : 2 * Math.PI;
  const middle = cone ? area.heading : 0;
  const points = Array.from({ length: 33 }, (_, i) => {
    const angle = middle + spread * (i / 32 - 0.5);
    return toWorld(Math.cos(angle) * radius, Math.sin(angle) * radius);
  });
  return cone ? [toWorld(0, 0), ...points] : points;
}
