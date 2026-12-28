// Optional art build. Node + @napi-rs/canvas, Python + Agent Sprite Forge 1.1.2.
// node build.cjs /path/to/agent-sprite-forge
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { mkdtempSync, mkdirSync, writeFileSync, readFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { resolve, join } = require('node:path');
const { execFileSync } = require('node:child_process');
const forge = resolve(process.argv[2], 'skills/generate2dsprite/scripts/hibit_fx.py');
const work = mkdtempSync(join(tmpdir(), 'ex-art-'));
console.log('Frames and Forge QA', work);
const styles = [
  'nova',
  'petal',
  'shock',
  'mend',
  'ward',
  'burst',
  'flame',
  'boost',
  'rune',
  'paint',
  'ice',
  'echo',
  'dust',
  'cuts',
  'heart',
  'notes',
];
const TAU = Math.PI * 2;
const count = 12,
  cell = 56;
const inks = ['#343434', '#686868', '#a0a0a0', '#cccccc', '#ffffff'];
function frame(style, i) {
  const src = createCanvas(320, 320),
    c = src.getContext('2d');
  c.translate(160, 160);
  c.scale(1.25, 1.25);
  const t = (i + 0.4) / count,
    e = 1 - (1 - t) ** 2,
    fade = 1 - t;
  function polygon(pts, ink) {
    c.fillStyle = inks[ink];
    c.beginPath();
    for (const [x, y] of pts) c.lineTo(x, y);
    c.closePath();
    c.fill();
  }
  function disk(r, ink, x = 0, y = 0) {
    c.fillStyle = inks[ink];
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  function rays(n, spin, fn) {
    for (let j = 0; j < n; j++) {
      c.save();
      c.rotate((TAU * j) / n + spin);
      fn(j);
      c.restore();
    }
  }
  function ring(r, w, ink) {
    c.lineWidth = w;
    c.strokeStyle = inks[ink];
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.stroke();
  }
  const d = 16 + e * 88;
  if (style === 'shock')
    rays(6, t * 0.35, (j) => {
      c.translate(d * 0.6, 0);
      c.scale(0.4 + fade, 0.4 + fade);
      polygon(
        [
          [-46, 2],
          [0, -18],
          [-4, -4],
          [44, -14],
          [-9, 19],
          [-3, 5],
        ],
        j % 2 ? 4 : 2
      );
    });
  if (style === 'nova' || style === 'burst')
    rays(style === 'nova' ? 8 : 13, t * 0.25, (j) => {
      const size = d * (j % 2 ? 0.7 : 1);
      polygon(
        [
          [size - 76 * fade, 0],
          [size - 26 * fade, -14 * fade],
          [size, 0],
          [size - 26 * fade, 14 * fade],
        ],
        j % 2 ? 2 : 4
      );
    });
  if (style === 'petal')
    rays(7, t * 1.1, (j) => {
      c.translate(d * 0.8, 0);
      c.rotate(t * 2);
      c.scale(0.24 + fade, 0.24 + fade);
      polygon(
        [
          [-28, 0],
          [0, -18],
          [28, -9],
          [18, 0],
          [28, 9],
          [0, 18],
        ],
        j % 2 ? 4 : 2
      );
    });
  if (style === 'paint' || style === 'dust' || style === 'flame')
    rays(11, t * 0.16, (j) => {
      const a = d * (0.46 + ((j * 13) % 7) / 16),
        r = (19 + 7 * (j % 3)) * fade + 2;
      disk(r, (j % 3) + 1, a, 0);
      if (style === 'flame')
        polygon(
          [
            [a - r, 0],
            [a, -r],
            [a + r * 1.6, r * 0.5],
            [a + r * 2.1, -r * 0.35],
            [a, r],
          ],
          j % 2 ? 3 : 4
        );
      if (style === 'paint') disk(r * 0.32, 3, a + 31, 0);
    });
  if (style === 'ward' || style === 'rune' || style === 'echo') {
    ring(d * 0.8, 9 * fade + 2, 2);
    rays(style === 'ward' ? 6 : 10, t * (style === 'rune' ? 1.8 : -0.4), (j) => {
      c.translate(d * 0.87, 0);
      c.scale(0.4 + fade, 0.4 + fade);
      if (style === 'ward')
        polygon(
          [
            [-12, -18],
            [6, -18],
            [15, 0],
            [6, 18],
            [-12, 18],
            [0, 0],
          ],
          j % 2 ? 2 : 4
        );
      else
        polygon(
          [
            [-10, 0],
            [0, -6],
            [18, 0],
            [0, 6],
          ],
          j % 2 ? 3 : 4
        );
    });
    if (style === 'echo') ring(d * 0.49, 7 * fade + 1, 4);
  }
  if (style === 'ice' || style === 'cuts')
    rays(style === 'ice' ? 8 : 5, t * 0.75, (j) => {
      c.translate(d * 0.72, 0);
      c.rotate(style === 'ice' ? 0.12 : 1.2);
      c.scale(0.3 + fade, 0.3 + fade);
      polygon(
        [
          [-52, 0],
          [0, -12],
          [42, 0],
          [0, 8],
        ],
        j % 2 ? 4 : 2
      );
    });
  if (['mend', 'boost', 'heart', 'notes'].includes(style))
    for (let n = 0; n < 6; n++) {
      c.save();
      c.translate(76 * Math.sin(n * 4.23), 42 - t * 115 + Math.cos(n * 3) * 33);
      c.scale(0.45 + fade * 0.7, 0.45 + fade * 0.7);
      const ink = 2 + (n % 3);
      c.fillStyle = inks[ink];
      if (style === 'mend') {
        c.fillRect(-6, -19, 12, 38);
        c.fillRect(-19, -6, 38, 12);
      }
      if (style === 'boost')
        polygon(
          [
            [-19, 10],
            [0, -14],
            [19, 10],
            [19, 22],
            [0, 0],
            [-19, 22],
          ],
          ink
        );
      if (style === 'heart') {
        disk(10, ink, 9, -7);
        disk(10, ink, -9, -7);
        polygon(
          [
            [-19, -7],
            [19, -7],
            [0, 18],
          ],
          ink
        );
      }
      if (style === 'notes') {
        disk(9, ink, -6, 11);
        c.fillRect(-2, -20, 6, 30);
        c.fillRect(0, -20, 14, 9);
      }
      c.restore();
    }
  disk(49 * fade ** 2 + 4, 3);
  disk(32 * fade ** 2 + 3, 4);
  return src.toBuffer('image/png');
}
async function build() {
  const atlas = createCanvas(cell * count, cell * styles.length);
  const ctx = atlas.getContext('2d');
  for (const [row, style] of styles.entries()) {
    const src = join(work, style),
      out = src + '-fx';
    mkdirSync(src);
    for (let i = 0; i < count; i++) writeFileSync(join(src, 'sheet-' + (i + 1) + '.png'), frame(style, i));
    execFileSync(
      'python3',
      [
        forge,
        'pixelize',
        '--frames',
        src,
        '--output-dir',
        out,
        '--target-px',
        '48',
        '--axis',
        'w',
        '--colors',
        '5',
        '--frame-ms',
        '60',
        '--name',
        style,
      ],
      { stdio: 'inherit' }
    );
    const meta = JSON.parse(readFileSync(join(out, 'sheet.json')));
    const sheet = await loadImage(join(out, 'sheet.png'));
    for (const [
      i,
      {
        frame: { x, y, w, h },
      },
    ] of meta.frames.entries()) {
      const k = Math.min(1, cell / Math.max(w, h)),
        width = Math.round(k * w),
        height = Math.round(k * h);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(
        sheet,
        x,
        y,
        w,
        h,
        i * cell + Math.floor((cell - width) / 2),
        row * cell + Math.floor((cell - height) / 2),
        width,
        height
      );
    }
  }
  writeFileSync(
    resolve(__dirname, '../../public/js/ex-atlas.js'),
    `// Generated with Agent Sprite Forge by tools/ex-forge/build.cjs.\nexport const cell = ${cell}, frames = ${count};\nexport const rows = ${JSON.stringify(styles)};\nexport const png = '${atlas.toDataURL()}';\n`
  );
}
build().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
