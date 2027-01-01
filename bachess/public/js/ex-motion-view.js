// Review both strips on the same 60 Hz clock. The normal attack has its
// own 30 Hz preparation, shot events and exit, independent of EX releases.
import { wholeClips, wholeFrame, drawWhole } from './whole-frames.js';
import { pixelIndex } from './ex-pixel-index.js';

export function attackClock(entry) {
  const {
    AttackStartDuration: start,
    AttackIngDuration: length,
    AttackEndDuration: end,
  } = entry.timing ?? { AttackStartDuration: 12, AttackIngDuration: 24, AttackEndDuration: 12 };
  const total = start + length + end;
  const keys = entry.samples.map((f) =>
    f < 0 ? start * (1 + f / 5) : f > length ? start + length + ((f - length) * end) / 5 : start + f
  );
  return {
    total,
    start,
    length,
    keys,
    releases: [...new Set(entry.shots)].map((f) => f + start),
    frame(t) {
      const last = keys.findLastIndex((k) => k <= t);
      return Math.max(0, last);
    },
  };
}

export function motionScene(key, entry, clip = 'attack') {
  const ref = pixelIndex[key];
  const attack = attackClock(entry);
  if (clip !== 'attack') {
    attack.total = wholeClips[key][clip];
    attack.releases = [];
  }
  const exLength = Math.round(30 * Object.values(ref.clips)[0]) || ref.duration;
  const last = 1 + 2 * Math.max(attack.total, exLength);
  const exTimes = ref.events.map(([frame]) => (frame * exLength) / ref.duration);
  return {
    clip,
    entry,
    attack,
    exTimes,
    exLength,
    last,
    frame: 0,
    step() {
      this.frame++;
    },
  };
}

export function exFrame(elapsed, duration) {
  return Math.max(0, Math.min(31, Math.round((elapsed * 31) / duration)));
}

function text(c, txt, x, y, size, color, weight = 700) {
  c.fillStyle = color;
  c.font = weight + ' ' + size + 'px "Noto Sans CJK KR", sans-serif';
  c.textAlign = 'center';
  c.fillText(txt, x, y);
}

function panel(c, x, label, caption, color, phase, progress, events, index, sheet, face, image, full) {
  const glow = c.createRadialGradient(x, 245, 12, x, 255, 246);
  glow.addColorStop(0, color + '34');
  glow.addColorStop(1, '#12274300');
  c.fillStyle = glow;
  c.fillRect(x - 207, 0, 414, 510);
  text(c, label, x, 45, 23, color, 900);
  text(c, caption, x, 73, 15, '#c9dbea');
  const active = events.some((t) => progress >= t && progress - t < 0.05);
  c.lineWidth = 1.5;
  for (const r of [130, 151]) {
    c.beginPath();
    c.ellipse(x, 351, r, r * 0.19, 0, 0, Math.PI * 2);
    c.strokeStyle = color + (active ? 'c0' : '65');
    c.stroke();
  }
  c.beginPath();
  c.ellipse(x, 351, 65, 11, 0, 0, Math.PI * 2);
  c.fillStyle = '#07132799';
  c.fill();
  c.imageSmoothingEnabled = false;
  if (full) drawWhole(c, image, full, x, 351, 314);
  else if (sheet.naturalWidth) c.drawImage(sheet, index * 88, face * 88, 88, 88, x - 176, 43, 352, 352);
  text(c, phase, x, 414, 17, '#f0f8ff');
  c.fillStyle = '#456077';
  c.fillRect(x - 153, 438, 306, 4);
  c.fillStyle = color;
  c.fillRect(x - 153, 438, 306 * progress, 4);
  for (const at of events) {
    c.fillStyle = at <= progress ? '#ffffff' : color;
    c.fillRect(x - 154 + 306 * at, 433, 2, 14);
  }
  text(
    c,
    'FRAME    ' + String((full?.index ?? index) + 1).padStart(2, '0') + '    /    ' + (full?.count ?? 32),
    x,
    476,
    13,
    color
  );
}

export function drawComparison(c, scene, key, direction, image) {
  const { entry, attack, exLength, exTimes, clip } = scene;
  const elapsed = (scene.frame - 1) / 2;
  const face = direction === 'auto' ? 1 : Number(direction);
  const whole = wholeClips[key];
  const time = !whole && elapsed && !(elapsed % attack.total) ? attack.total : elapsed % attack.total;
  const action = { idle: '대기', run: '달리기' }[clip];
  const phase = time < attack.start ? '조준 준비' : time < attack.start + attack.length ? '기본 공격' : '자세 복귀';
  const ex = Math.min(elapsed, exLength);
  c.save();
  c.fillStyle = '#102238';
  c.fillRect(0, 0, 840, 510);
  c.fillStyle = '#91bbdc30';
  for (let j = 98; j < 387; j += 20) for (let i = 10; i < 840; i += 20) c.fillRect(i, j, 1.5, 1.5);
  c.fillStyle = '#42627b88';
  c.fillRect(419, 24, 1, 462);
  const shots = attack.releases.length;
  const label = shots ? '발사 ' + shots + '회  ·  피해 판정 ' + entry.shots.length + '회' : '스페셜  ·  자세 예시';
  panel(
    c,
    210,
    action ?? '기본 공격',
    action ? '전신  ·  30 fps' : label,
    '#56e4f4',
    action ? '반복 재생' : phase,
    time / attack.total,
    attack.releases.map((t) => t / attack.total),
    attack.frame(time),
    whole ? null : image('basic/' + entry.key + '.png'),
    face,
    image,
    whole && wholeFrame(key, clip, time, face)
  );
  const exLabel =
    key === 'shimiko'
      ? '책 지원  ·  각색'
      : (exLength / 30).toFixed(2) + '초  ·  발동 시점 ' + new Set(exTimes).size + '곳';
  const status =
    ex < exTimes[0]
      ? '시전 준비'
      : ex < exTimes.at(-1)
        ? '연속 발동'
        : ex < exLength * 0.82
          ? '스킬 발동'
          : '자세 복귀';
  panel(
    c,
    630,
    'EX 스킬',
    exLabel,
    '#ffd270',
    status,
    ex / exLength,
    exTimes.map((t) => t / exLength),
    exFrame(ex, exLength),
    whole ? null : image('actors/' + key + '.png'),
    face,
    image,
    whole && wholeFrame(key, 'ex', ex, face)
  );
  c.restore();
}
