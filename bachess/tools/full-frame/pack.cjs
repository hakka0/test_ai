// Input is one complete 1536x1024 RGBA PNG per time sample. No bounding-box
// normalization per frame, flipping, rigging or body-part compositing.
const { readFile, mkdir, writeFile } = require('node:fs/promises');
const { resolve, join } = require('node:path');
const sharp = require('sharp');

async function pack(source, destination, clip, count) {
  const width = 2560,
    height = 256 * Math.ceil(count / 10);
  const views = Array.from({ length: 6 }, () => Buffer.alloc(width * height * 4));
  for (let i = 0; i < count; i++) {
    const path = join(source, clip, String(i).padStart(3, '0') + '.png');
    const png = sharp(await readFile(path));
    const meta = await png.metadata();
    if (meta.width !== 1536 || meta.height !== 1024 || !meta.hasAlpha)
      throw Error(path + ' requires a transparent 3x2 sheet');
    const pixels = await png.resize(756, 504).raw().toBuffer();
    for (const [face, view] of views.entries()) {
      let visible = 0;
      for (let row = 0; row < 252; row++) {
        const src = ((Math.floor(face / 3) * 252 + row) * 756 + (face % 3) * 252) * 4;
        const dst = ((Math.floor(i / 10) * 256 + row + 2) * width + (i % 10) * 256 + 2) * 4;
        for (let col = 0; col < 252; col++) {
          if (pixels[src + col * 4 + 3] < 64) continue;
          if (!row || !col || row === 251 || col === 251) throw Error(path + ' clipped view ' + face);
          visible++;
        }
        if (row > 0 && row < 251) pixels.copy(view, dst, src, src + 252 * 4);
      }
      if (visible < 1000) throw Error(path + ' empty view ' + face);
    }
  }
  for (const [face, view] of views.entries()) {
    const data = await sharp(view, { raw: { width, height, channels: 4 } })
      .webp({ lossless: true, effort: 3 })
      .toBuffer();
    await writeFile(join(destination, clip + '-' + face + '.webp'), data);
  }
  console.log(clip, count, 'x 6');
}

async function main() {
  const { wholeClips } = await import('../../public/js/whole-frames.js');
  const [key, source, output] = process.argv.slice(2);
  if (!source || !Object.hasOwn(wholeClips, key)) throw Error('pack.cjs <student> <source> [output]');
  const dest = output || resolve(__dirname, '../../public/ex-pixel/whole', key);
  await mkdir(dest, { recursive: true });
  for (const [clip, count] of Object.entries(wholeClips[key])) await pack(source, dest, clip, count);
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
