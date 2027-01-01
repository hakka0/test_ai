// The source for each instant is a single 3x2 sheet. Store by view so the
// browser needs only two decoded atlases when comparing two motions.
export const wholeClips = {
  yuuka: { attack: 50, ex: 70, idle: 60, run: 18 },
};

export function wholePath(key, clip, face) {
  return 'whole/' + key + '/' + clip + '-' + face + '.webp';
}

export function wholeFrame(key, clip, time, face) {
  const count = wholeClips[key][clip];
  const index = Math.max(0, Math.min(count - 1, Math.floor(time)));
  return {
    name: wholePath(key, clip, face),
    index,
    count,
    x: (index % 10) * 256,
    y: Math.floor(index / 10) * 256,
  };
}

export function drawWhole(c, image, frame, x, feet, size) {
  const sheet = image(frame.name);
  if (!sheet.naturalWidth) return;
  c.imageSmoothingEnabled = true;
  c.imageSmoothingQuality = 'high';
  c.drawImage(sheet, frame.x, frame.y, 256, 256, x - size / 2, feet - size * 0.875, size, size);
}

// The battle runs faster than the pose viewer. Align the shield pose with
// its simulation event, then resume the idle loop on the 60 Hz clock.
export function wholeBattleFrame(key, face, tick, releaseTick, releaseFrame) {
  const { ex, idle } = wholeClips[key];
  const end = Math.ceil((ex * releaseTick) / releaseFrame);
  if (tick < end) return wholeFrame(key, 'ex', (tick * releaseFrame) / releaseTick, face);
  return wholeFrame(key, 'idle', Math.floor((tick - end) / 2) % idle, face);
}
