// The pixel lab keeps all media local. The downloadable HTML embeds exactly
// the same images as the Pages build. Decode only the selected actor in full.
import { wholeClips, wholeBattleFrame, wholePath, drawWhole } from './whole-frames.js';
import { exFrame } from './ex-motion-view.js';
import { pixelIndex, statusRows } from './ex-pixel-index.js';
import { statuses, drawExAction, drawExArea, drawStatus } from './ex-effects.js';
import { project } from './ex-lab-stage.js';

const files = globalThis.EX_PIXEL_FILES;
const pictures = new Map();
export function image(name) {
  if (!pictures.has(name)) {
    const pic = new Image();
    pic.src = files?.[name] ?? 'ex-pixel/' + name + '?v=2';
    pictures.set(name, pic);
  }
  return pictures.get(name);
}
export async function loadPixelActor(key, basic, direction, clip) {
  const face = direction === 'auto' ? (basic ? 1 : 4) : Number(direction);
  const layers = wholeClips[key]
    ? [wholePath(key, 'ex', face), wholePath(key, basic ? clip : 'idle', face)]
    : ['actors/' + key + '.png'];
  if (basic && !wholeClips[key]) layers.push('basic/' + basic + '.png');
  if (!basic) layers.push('status.png', 'impact.png');
  for (const name of pictures.keys()) {
    if (/^(whole|actors|basic)\//.test(name) && !layers.includes(name)) pictures.delete(name);
  }
  await Promise.all(layers.map((name) => image(name).decode()));
}
const layer = document.createElement('canvas');
layer.width = 504;
layer.height = 306;
const lc = layer.getContext('2d');

export function pixelPass(c, fn) {
  lc.setTransform(0.6, 0, 0, 0.6, 0, 0);
  lc.clearRect(0, 0, 840, 510);
  fn(lc);
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(layer, 0, 0, 840, 510);
  c.restore();
}

export function pixelAreas(c, visuals, age, pinned, palette, still) {
  const seen = new Set();
  pixelPass(c, (ctx) => {
    for (const v of visuals.toReversed()) {
      if (!v.warning || (age(v) >= 1 && (!pinned || v.field))) continue;
      const a = v.area;
      // Repeated pellets must not paint an opaque wedge or a stack of rings.
      const id = [
        v.team,
        a.shape,
        a.unit?.id,
        a.x,
        a.y,
        a.heading,
        a.length,
        a.radius,
        a.width,
        a.angle,
        a.count,
      ].join('/');
      if (seen.has(id)) continue;
      seen.add(id);
      drawExArea(ctx, project, v, still ? 0.5 : Math.min(1, age(v)), age(v) >= 1, palette);
    }
  });
}

export function drawActor(c, sim, key, p, direction, still) {
  const whole = wholeClips[key];
  const sheet = whole ? null : image('actors/' + key + '.png');
  const ref = pixelIndex[key];
  const attack = sim.visuals.find((v) => v.team === 'enemy')?.area;
  const dx = attack ? Math.cos(attack.heading) : 0,
    dy = attack ? Math.sin(attack.heading) : -1;
  const face =
    direction === 'auto'
      ? (dy < 0 ? 3 : 0) + (Math.abs(dx) < 0.35 * Math.abs(dy) ? 1 : dx < 0 ? 0 : 2)
      : Number(direction);
  const f = sim.frame - 1;
  const end = Math.max(30, ref.duration * 0.84, sim.caster.skill.rules[sim.variant].steps.at(-1).atTick + 12);
  // Impacts and field pulses have their own clock. They never rewind a pose.
  const phase = sim.visuals.length && f < end ? exFrame(f, end) : 0;
  c.save();
  c.fillStyle = '#081320a8';
  c.strokeStyle = '#4bf2ed';
  c.lineWidth = 1.5;
  c.beginPath();
  c.ellipse(p.x, p.y, 34, 9, 0, 0, Math.PI * 2);
  c.fill();
  c.stroke();
  c.imageSmoothingEnabled = false;
  if (whole) {
    // Keep the authored release frame on the simulation tick that grants the shield.
    const tick = sim.caster.skill.rules[sim.variant].steps[0].atTick;
    const frame = wholeBattleFrame(key, face, f, tick, ref.events[0][0]);
    drawWhole(c, image, frame, p.x, p.y, 112);
  } else if (sheet.naturalWidth)
    c.drawImage(sheet, phase * 88, face * 88, 88, 88, Math.round(p.x - 70), Math.round(p.y - 123), 140, 140);
  c.restore();
}

export function pixelAction(c, key, active, age, still) {
  const clean = active.filter((v) => !v.field);
  const impacts = clean.filter((v) => !v.warning).slice(-3);
  const warning = clean.findLast((v) => v.warning);
  pixelPass(c, (ctx) => {
    for (const v of [...impacts, ...(warning ? [warning] : [])]) {
      // Each split hit owns one trace. Use the student-specific rail, missile,
      // aerial, field and support drawings from the existing PC presentation.
      drawExAction(ctx, project, { ...v, pixel: true }, age(v), still);
    }
  });
  const fx = image('impact.png');
  if (!fx.naturalWidth) return;
  c.save();
  c.imageSmoothingEnabled = false;
  const seen = new Set();
  for (const v of impacts.toReversed()) {
    const t = still ? 0.45 : age(v);
    for (const u of v.selected ?? []) {
      if (seen.has(u)) continue;
      seen.add(u);
      const p = project(u.x, u.y);
      const size = v.team === 'enemy' ? 100 : 82;
      c.globalAlpha = Math.min(0.95, (1 - t) * 3);
      c.drawImage(
        fx,
        Math.floor(t * 12) * 64,
        pixelIndex[key].impact * 64,
        64,
        64,
        Math.round(p.x - size / 2),
        Math.round(p.y - 24 - size / 2),
        size,
        size
      );
    }
  }
  c.restore();
}

const icons = {
  기절: 'stun',
  도발: 'provoke',
  공포: 'fear',
  혼란: 'confusion',
  집중: 'focus',
  표식: 'mark',
  공격: 'attack',
  방어: 'defense',
  사거리: 'range',
  공속: 'speed',
  치명: 'crit',
  치피: 'critDamage',
  피해: 'hurt',
  스킬: 'skill',
  보호막: 'shield',
  피격: 'heal',
  이속: 'walk',
  관통: 'pierce',
};
export function pixelStatus(c, battle, u, p, isCaster, still) {
  const y = Math.max(38, p.y - (isCaster ? 106 : 64));
  const states = statuses(battle, u);
  drawStatus(c, battle, u, p.x, y);
  const keys = states.map((s) => {
    const stat = icons[s.label.split(/[ ↑↓]/)[0]];
    const code = {
      attack: 'AttackPower',
      speed: 'NormalAttackSpeed',
      defense: 'DefensePower',
      range: 'WeaponRange',
    }[stat];
    if (code) return (s.good ? 'Buff_' : 'Debuff_') + code;
    return stat ?? (s.good ? 'buff' : 'debuff');
  });
  for (const job of battle.ruleCombat.periodic) {
    if (job.targetUnit === u || (job.effect.scope === 'follow' && job.source === u)) {
      keys.push(job.effect.mode === 'damage' ? (job.source.def.key === 'midori' ? 'poison' : 'burn') : 'regen');
    }
  }
  const atlas = image('status.png');
  if (!atlas.naturalWidth) return;
  const unique = [...new Set(keys)].slice(0, 5);
  c.save();
  c.imageSmoothingEnabled = false;
  unique.forEach((key, i) => {
    c.drawImage(
      atlas,
      still ? 0 : (Math.floor(battle.time * 8) % 8) * 24,
      statusRows.indexOf(key) * 24,
      24,
      24,
      Math.round(p.x - 11 + (i - (unique.length - 1) / 2) * 22),
      Math.max(1, Math.round(y - 30 - 16 * Math.max(0, states.length - 1))),
      22,
      22
    );
  });
  c.restore();
}
