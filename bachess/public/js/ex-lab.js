import { wholeClips } from './whole-frames.js';
import { pixelIndex } from './ex-pixel-index.js';
import { drawComparison, motionScene } from './ex-motion-view.js';
import { image, drawActor, loadPixelActor, pixelAction, pixelAreas, pixelStatus } from './ex-pixel-art.js';
import { BOARD_H, BOARD_W, PC_MODE, DEFAULT_UNITS } from './data.js';
import { exPlans } from './ex-plans.js';
import { drills as standardDrills, pixelDrills, pixelVariants, training, formation } from './ex-lab-battle.js';
import { drawExAction, drawExArea, drawShield, drawStatus, exColor, teamRangeColors } from './ex-effects.js';
import { drawArena, drawDrone, project, placement } from './ex-lab-stage.js';

const $ = (id) => document.getElementById(id);
const canvas = document.querySelector('canvas'),
  c = canvas.getContext('2d');
const pixel = Boolean(globalThis.EX_PIXEL_FILES) || new URLSearchParams(location.search).get('pixel') === '1';
let motions,
  loadVersion = 0;
let comparing = pixel && new URLSearchParams(location.search).get('view') !== 'combat';
const drills = pixel ? pixelDrills : standardDrills;
const actor = (id) => (pixel ? pixelIndex[id].student : id);
const durationOf = (id) => (pixel ? Object.values(pixelIndex[id].clips)[0] : exPlans[id]?.seconds);
const icons = {
  yuuka: 'M20 3 34 9V19Q34 29 20 37Q6 29 6 19V9Z M20 9V29 M12 13 28 23 M28 13 12 23',
  aru: 'M20 2V13M20 27V38M2 20H13M27 20H38M20 6A14 14 0 1 0 20.01 6 M20 16A4 4 0 1 0 20.01 16',
  hibiki:
    'M9 5V16M20 2V13M31 5V16 M5 22 9 28 13 22 9 16Z M16 19 20 25 24 19 20 13Z M27 22 31 28 35 22 31 16Z M5 34H35',
  alice: 'M3 32 18 17 15 11 30 10 37 3 30 17 29 24 23 22 8 37ZM9 23 3 12 14 15M18 31 28 36 26 27',
  serina: 'M5 12H35V33H5Z M13 12V6H27V12 M20 16V29 M13.5 22.5H26.5',
};
const defs = Object.fromEntries(DEFAULT_UNITS.map((u) => [u.key, u]));
if (pixel) {
  defs.toki_armed = defs.toki;
  $('mode').textContent = '기존 훈련장';
  $('mode').href = 'ex-lab.html';
  if (globalThis.EX_PIXEL_FILES) $('mode').hidden = true;
  $('direction').hidden = false;
  $('palette').value = 'ally';
  $('rate').value = '1';
  $('pin').checked = false;
  $('heading').textContent = '도트 EX 훈련장';
}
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
  if (comparing) return motionScene(key, motions[key][Number($('form').value)], $('clip').value);
  return training(key, star, points, $('debuff').checked, $('break').checked, pixel, Number($('variant').value));
}
function reset(resume = true) {
  sim = fresh();
  if (pixel && !comparing && key === 'koyuki')
    $('desc').textContent = drills[key].detail.replace(
      /\d+회/,
      sim.caster.skill.rules[sim.variant].steps.length + '회'
    );
  sim.step();
  carry = 0;
  $('seek').max = sim.last;
  if (comparing) {
    $('ticks').replaceChildren();
    play(resume);
    render();
    return;
  }
  // Preflight the same deterministic scenario so the markers also reflect misses.
  const preview = fresh();
  while (preview.frame < preview.last) preview.step();
  // Stretch only the authored cast, leaving subsequent field ticks at 1x.
  clipEnd = Math.ceil(
    Math.max(1, ...preview.visuals.filter((v) => !v.field && !v.pulse).map((v) => v.start + v.max * 60))
  );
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
function refreshActor(keepTime = false) {
  const version = ++loadVersion;
  const normal = comparing ? motions[key][Number($('form').value)].key : null;
  const resume = playing;
  if (keepTime) play(false);
  else reset(false);
  loadPixelActor(key, normal, $('direction').value, $('clip').value)
    .then(() => {
      if (version !== loadVersion) return;
      if (keepTime) {
        render();
        play(resume);
      } else reset(!motion.matches);
    })
    .catch(() => {
      if (version === loadVersion) $('desc').textContent = '시트를 읽지 못했습니다. 학생을 다시 선택해 주세요.';
    });
}
function view(showComparison) {
  comparing = showComparison;
  document.body.classList.toggle('comparing', comparing);
  $('compare').setAttribute('aria-pressed', comparing);
  $('combat').setAttribute('aria-pressed', !comparing);
  $('priorFrame').hidden = $('nextFrame').hidden = !comparing;
  $('original').hidden = comparing;
  if (comparing && $('rate').value === 'clip') $('rate').value = '1';
  canvas.setAttribute(
    'aria-label',
    comparing ? '기본 공격과 EX 동작 비교' : '전투 훈련장. 기체를 드래그해 배치를 변경합니다.'
  );
  document.querySelector('footer').textContent = comparing
    ? '같은 방향에서 두 동작을 비교합니다. 왼쪽 동작은 자체 주기로 반복하고, EX는 클립 길이에 맞춰 재생합니다. 눈금은 발사와 발동 시점입니다.'
    : '시전자와 표적을 드래그해 배치를 바꿀 수 있습니다. 전투 수치는 오토체스 기준입니다.';
}
function select(id) {
  key = id;
  points = formation(key, pixel);
  if (location.hash.slice(1) !== key) location.hash = key;
  $('title').textContent = defs[key].skill.name;
  $('kind').textContent = drills[key].label;
  $('desc').textContent = drills[key].detail;
  if (pixel) {
    const variants = pixelVariants[key] ?? [];
    $('variant').hidden = !variants.length;
    $('variant').replaceChildren(...variants.map((label, i) => new Option(label, i)));
    $('direction').onchange = () => (wholeClips[key] ? refreshActor(true) : render());
    $('clip').hidden = !comparing || !wholeClips[key];
    $('clip').value = 'attack';
    $('form').value = '0';
    $('form').hidden = !comparing || motions[id].length === 1;
    if (comparing) {
      $('desc').textContent =
        defs[id].name +
        '   /   ' +
        defs[id].weapon +
        (wholeClips[id] ? '   ·   전신 6방향   ·   30 fps' : '   ·   6방향   ·   동작별 32프레임');
    }
  }
  const duration = durationOf(key);
  $('original').disabled = !duration;
  $('original').textContent = duration ? 'EX ' + duration.toFixed(2) + '초' : 'EX 길이 없음';
  if (!duration && $('rate').value === 'clip') $('rate').value = '.5';
  $('rate').title =
    'EX 길이는 원본 클립 시간에 맞춰 시전 연출의 재생 속도를 바꿉니다. 시간 막대는 전투 시간입니다.';
  $('breaker').hidden = key !== 'yuuka';
  for (const b of $('roster').children) {
    b.setAttribute('aria-pressed', b.dataset.key === key);
    if (b.dataset.key === key) b.scrollIntoView({ block: 'nearest' });
  }
  if (pixel) refreshActor();
  else reset(!motion.matches);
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
  if (comparing) {
    drawComparison(c, sim, key, $('direction').value, image);
    $('seek').value = sim.frame;
    $('clock').textContent = ((sim.frame - 1) / 60).toFixed(2) + ' / ' + ((sim.last - 1) / 60).toFixed(2) + 's';
    return;
  }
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
  const rangeMode = $('palette').value;
  const palette =
    rangeMode === 'enemy' ? [...teamRangeColors].reverse() : rangeMode === 'ally' ? teamRangeColors : null;
  if (pixel) pixelAreas(c, visuals, age, $('pin').checked, palette, still);
  else
    for (const v of visuals) {
      if (!v.warning || (v.field && (age(v) >= 1 || $('pin').checked))) continue;
      const done = age(v) >= 1;
      if (!done || $('pin').checked) drawExArea(c, project, v, still ? 0.5 : Math.min(1, age(v)), done, palette);
    }
  c.restore();
  const sorted = [...sim.units].sort((a, b) => a.y - b.y);
  for (const u of sorted) {
    const p = project(u.x, u.y);
    const cast =
      u === caster && !still && $('effects').checked ? active.findLast((v) => !v.field && !v.pulse) : null;
    if (pixel && u === caster) drawActor(c, sim, key, p, $('direction').value, still);
    else
      drawDrone(
        c,
        p,
        u,
        u === caster ? key : null,
        still ? 0 : now,
        cast ? { plan: exPlans[key], warning: cast.warning, t: age(cast), phase: cast.phase } : null
      );
    if (u.shield > 0) drawShield(c, p.x, p.y - 21, 43, still ? 0 : now);
  }
  if ($('effects').checked) {
    if (pixel) pixelAction(c, key, active, age, still);
    else for (const v of active) drawExAction(c, project, v, age(v), still);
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
    if ($('status').checked) {
      if (pixel) pixelStatus(c, battle, u, p, u === caster, still);
      else drawStatus(c, battle, u, p.x, p.y - 64);
    }
    if (u === caster || (!u.team && u !== caster))
      frameText(u === caster ? defs[key].name : Math.round(u.hp) + ' / ' + u.maxHp, p.x, p.y + 29, '#e6faff', 12);
    const changes = log.filter((e) => e.unit === u && frame - e.at < 48).slice(-3);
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
      frameText(prefix + e.amount, p.x + side, Math.max(40, p.y - 42 - (still ? 0 : t * 25)) - i * 17, color, 18);
      c.globalAlpha = 1;
    });
  }
  $('clock').textContent = now.toFixed(2) + ' / ' + (last / 60).toFixed(2) + 's';
  $('seek').value = frame;
  $('stage').textContent = !visuals.length
    ? '사거리 밖'
    : active.some((v) => v.warning && !v.field)
      ? sim.events.length
        ? '연속 시전'
        : '범위 예고'
      : caster.shield > 0
        ? '보호막 유지'
        : active.some((v) => v.field)
          ? '영역 유지'
          : active.length
            ? '효과 발동'
            : key === 'yuuka'
              ? caster.hp < caster.maxHp
                ? '보호막 파괴'
                : '보호막 만료'
              : '시전 완료';
  const sum = (name) => log.filter((e) => e.name === name).reduce((a, b) => a + b.amount, 0);
  const hits = log.filter((e) => e.name === '피해' && e.unit.team !== caster.team);
  const affected = new Set(visuals.filter((v) => !v.warning).flatMap((v) => v.selected ?? []));
  const result = [];
  if (hits.length)
    result.push(
      new Set(hits.map((e) => e.unit)).size +
        '명 적중  ·  ' +
        hits.length +
        '회  ·  피해 ' +
        Math.round(caster.damageDealt)
    );
  if (sum('회복')) result.push('회복량 +' + sum('회복'));
  if (sum('보호막') || key === 'yuuka') {
    result.push('잔여 보호막 ' + Math.ceil(sim.units.reduce((n, u) => n + u.shield, 0)));
    if (key === 'yuuka') result.push('흡수 ' + sum('흡수'));
  }
  $('result').textContent = result.join(' · ') || (affected.size ? affected.size + '명 적용' : '적용 0명');
}
function animate(time) {
  if (playing) {
    const mode = $('rate').value;
    const speed =
      mode === 'clip' ? (sim.frame < clipEnd ? (clipEnd - 1) / (60 * durationOf(key)) : 1) : Number(mode);
    carry += Math.min(100, time - previous) * 0.06 * speed;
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
function iconFor(id) {
  if (icons[id]) return icons[id];
  const { style, fx } = exPlans[id];
  if (['scope', 'scan', 'pen', 'bloom'].includes(style)) return icons.aru;
  if (['guard', 'ward'].includes(style)) return icons.yuuka;
  if (['med', 'mend', 'heart'].includes(fx) || style === 'med') return icons.serina;
  if (['hail', 'firework', 'rocket', 'meteor'].includes(style)) return icons.hibiki;
  if (['rail', 'dash', 'ricochet'].includes(style)) return icons.alice;
  if (['wave', 'link', 'cross', 'pulse'].includes(style))
    return 'M20 2V38M2 20H38M7 7L33 33M7 33L33 7M20 7A13 13 0 1 0 20.01 7';
  if (['snack', 'ticket', 'book', 'box', 'stamp', 'load'].includes(style))
    return 'M5 15L20 4L35 15V24L20 13L5 24ZM5 34L20 23L35 34';
  if (['lob', 'dice', 'mine', 'bottle'].includes(style))
    return 'M9 15L20 5L31 15L32 28L20 36L8 28ZM8 20H32M16 12V28M24 12V28';
  if (['drone', 'salvo', 'fan', 'fire', 'twin'].includes(style))
    return 'M4 33L10 12L16 33M16 33L20 4L24 33M24 33L30 12L36 33M5 33H35';
  return 'M5 5L18 12L23 3L27 13L37 12L30 24L36 34L21 29L12 37L11 26L2 21L12 15Z';
}

function setupSearch() {
  const buttons = [...$('roster').children];
  const filtered = () => buttons.filter((b) => !b.hidden);
  function navigate(delta) {
    const visible = filtered();
    if (!visible.length) return;
    const at = visible.findIndex((b) => b.dataset.key === key);
    visible[at < 0 ? 0 : (at + delta + visible.length) % visible.length].click();
  }
  $('query').oninput = () => {
    const needle = $('query').value.toLowerCase().replace(/\s/g, '');
    for (const b of buttons) {
      const id = b.dataset.key,
        def = defs[id];
      b.hidden = ![id, def.name, def.skill.name, def.weapon, drills[id].label, drills[id].detail].some((s) =>
        s.toLowerCase().replace(/\s/g, '').includes(needle)
      );
    }
    const n = filtered().length;
    $('total').textContent = n === buttons.length ? n : n + ' / ' + buttons.length;
    $('none').hidden = n > 0;
    $('roster').scrollTop = 0;
  };
  $('query').onkeydown = (e) => {
    if (e.key === 'Enter') filtered()[0]?.click();
  };
  $('prev').onclick = () => navigate(-1);
  $('next').onclick = () => navigate(1);
  $('query').oninput();
}
async function setup() {
  if (pixel) {
    motions =
      globalThis.EX_PIXEL_FILES?.motions ?? (await fetch('ex-pixel/motions.json?v=2').then((r) => r.json()));
    $('views').hidden = false;
    $('compare').onclick = () => {
      view(true);
      select(key);
    };
    $('combat').onclick = () => {
      view(false);
      select(key);
    };
    $('form').onchange = $('clip').onchange = () => refreshActor();
    $('priorFrame').onclick = () => seek(Math.max(1, sim.frame - 2));
    $('nextFrame').onclick = () => seek(Math.min(sim.last, sim.frame + 2));
    view(comparing);
    const atlas = globalThis.EX_PIXEL_FILES?.['avatars.png'] ?? 'ex-pixel/avatars.png?v=2';
    $('roster').style.setProperty('--avatars', 'url("' + atlas + '")');
    $('variant').onchange = () => reset();
  }
  for (const id of Object.keys(drills)) {
    const b = document.createElement('button');
    b.dataset.key = id;
    b.style.setProperty('--ink', exColor[actor(id)]);
    b.innerHTML =
      '<svg viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="2.7" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="' +
      iconFor(actor(id)) +
      '"/></svg><span><b></b><small></small></span>';
    b.querySelector('b').textContent = defs[id].name + (id === 'toki_armed' ? ' · 변신 후' : '');
    if (pixel) {
      const thumb = document.createElement('div');
      thumb.className = 'avatar';
      thumb.style.backgroundPosition = '0 -' + pixelIndex[id].impact * 56 + 'px';
      b.querySelector('svg').replaceWith(thumb);
    }
    b.querySelector('small').textContent = defs[id].skill.name;
    b.title = defs[id].name + ' · ' + defs[id].skill.name;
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
    points = formation(key, pixel);
    reset();
  };
  for (const name of ['status', 'effects', 'pin', 'palette']) $(name).onchange = render;
  for (const name of ['break', 'debuff']) $(name).onchange = () => reset();
  const xy = (e) => ({ x: (e.offsetX * 840) / canvas.clientWidth, y: (e.offsetY * 510) / canvas.clientHeight });
  canvas.onpointerdown = (e) => {
    if (comparing) return;
    const p = xy(e);
    const i = sim.units.findIndex((u) => {
      const q = project(u.x, u.y);
      return Math.hypot(p.x - q.x, p.y - q.y + 20) < 34;
    });
    if (i < 0) return;
    canvas.setPointerCapture(e.pointerId);
    const { x, y } = sim.units[i];
    drag = { i, original: { x, y }, p };
    play(false);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const { original, i, p } = drag;
    const q = project(original.x, original.y),
      m = xy(e);
    if (Math.hypot(m.x - p.x, m.y - p.y) < 1) return;
    const next = placement(q.x + m.x - p.x, q.y + m.y - p.y);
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
  setupSearch();
  const initial = location.hash.slice(1);
  select(Object.hasOwn(drills, initial) ? initial : comparing ? 'yuuka' : 'shiroko');
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1);
    if (key !== id && Object.hasOwn(drills, id)) select(id);
  });
  requestAnimationFrame(animate);
}
let previous = performance.now(),
  clipEnd = 0;
if (PC_MODE)
  setup().catch((error) => {
    $('desc').textContent = '훈련 자료를 읽지 못했습니다. 페이지를 다시 열어 주세요.';
    console.error(error);
  });
else document.querySelector('main').textContent = 'PC에서 마우스로 사용할 수 있는 훈련장입니다.';
