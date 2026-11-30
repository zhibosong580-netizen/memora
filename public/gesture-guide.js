const steps = [
  {
    kind: 'spread', title: '张开五指，散成银河',
    text: '手掌朝向摄像头，张开五指并稍停。粒子会散成银河，照片落到下方。',
  },
  {
    kind: 'browse', title: '左右移动手掌，预选照片',
    text: '银河状态下，放松手指，整只手左右平移。照片会依次亮起金框。',
  },
  {
    kind: 'photo', title: '双指张合，打开或关闭照片',
    text: '照片亮起金框后，拇指和食指先靠近再拉开，打开详情。双指再次靠近，返回照片列。',
  },
  {
    kind: 'gather', title: '握拳，回到圣诞树',
    text: '对着摄像头握拳并稍停。银河会聚回树形，照片重新挂到树上。',
  },
  {
    kind: 'rotate', title: '伸出食指，左右旋转树',
    text: '在树形状态下只伸出食指，整只手左右移动。收回食指后可切换动作。',
  },
  {
    kind: 'zoom', title: '双指张合，缩放圣诞树',
    text: '在树形状态下，拇指和食指从捏合到张开可放大树，再靠近恢复原始大小。',
  },
];

// Each finger is drawn from its base to its tip, then blended between poses.
const fist = [
  [[47, 110], [40, 99], [49, 87], [66, 87]],
  [[52, 86], [51, 68], [60, 65], [64, 81]],
  [[68, 79], [68, 63], [77, 66], [77, 83]],
  [[84, 83], [85, 70], [94, 73], [91, 88]],
  [[98, 91], [99, 80], [107, 83], [102, 94]],
];
const palm = [
  [[47, 110], [34, 99], [22, 83], [12, 66]],
  [[52, 86], [47, 63], [44, 44], [42, 24]],
  [[68, 79], [67, 55], [66, 34], [65, 14]],
  [[84, 83], [88, 63], [90, 44], [91, 26]],
  [[98, 91], [105, 73], [109, 58], [112, 44]],
];
const point = [fist[0], palm[1], ...fist.slice(2)];
const pinch = [
  [[47, 110], [33, 94], [30, 68], [42, 51]],
  [[52, 86], [52, 59], [48, 45], [43, 49]],
  ...fist.slice(2),
];
const openPinch = [palm[0], palm[1], ...fist.slice(2)];
const relaxed = palm.map((finger, i) => finger.map(([x, y], j) => [
  x * .69 + fist[i][j][0] * .31,
  y * .69 + fist[i][j][1] * .31,
]));

const mix = (a, b, t) => a + (b - a) * t;
const clamp = n => Math.min(1, Math.max(0, n));
const ease = n => { const t = clamp(n); return t * t * (3 - 2 * t); };
const cycle = s => ease((s - .12) / .26) * (1 - ease((s - .57) / .26));
const widths = [15, 13, 14, 13, 11];

const particles = Array.from({length: 184}, (_, i) => {
  const unit = salt => ((Math.sin((i + 1) * (salt + 2.53)) * 43758.5453) % 1 + 1) % 1;
  return [unit(2), unit(7), unit(11), unit(13)];
});

function arrow(ctx, x, y, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(-4, -3);
  ctx.lineTo(0, 0);
  ctx.lineTo(-4, 3);
  ctx.stroke();
  ctx.restore();
}

function hand(ctx, from, to, amount, slide, cue) {
  ctx.save();
  ctx.translate(28 + slide, 12);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (cue === 'move') {
    ctx.strokeStyle = '#e9b575a0';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ctx.beginPath();
    ctx.moveTo(21 - slide, 3);
    ctx.lineTo(105 - slide, 3);
    ctx.stroke();
    ctx.setLineDash([]);
    arrow(ctx, 21 - slide, 3, Math.PI);
    arrow(ctx, 105 - slide, 3, 0);
  }

  ctx.fillStyle = '#6f4833';
  ctx.strokeStyle = '#f3ca92';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(53, 145);
  ctx.bezierCurveTo(54, 129, 47, 126, 45, 114);
  ctx.bezierCurveTo(40, 105, 45, 94, 48, 85);
  ctx.bezierCurveTo(52, 73, 76, 75, 86, 81);
  ctx.bezierCurveTo(107, 80, 108, 96, 105, 113);
  ctx.bezierCurveTo(103, 127, 91, 133, 91, 145);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const tips = [];
  for (const i of [4, 3, 2, 1, 0]) {
    const points = from[i].map(([x, y], j) => [mix(x, to[i][j][0], amount), mix(y, to[i][j][1], amount)]);
    tips[i] = points[3];
    ctx.beginPath();
    ctx.moveTo(...points[0]);
    ctx.quadraticCurveTo(...points[1], ...points[2]);
    ctx.lineTo(...points[3]);
    ctx.lineWidth = widths[i] + 2;
    ctx.strokeStyle = '#efc38b';
    ctx.stroke();
    ctx.lineWidth = widths[i];
    ctx.strokeStyle = '#8e5e41';
    ctx.stroke();
  }

  const active = cue === 'pinch' ? [tips[0], tips[1]] : cue === 'move' && to === point ? [tips[1]] : [];
  if (active.length === 2) {
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(...active[0]);
    ctx.lineTo(...active[1]);
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = '#fff1ce';
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.fillStyle = '#fff2d5';
  ctx.shadowBlur = 8;
  ctx.shadowColor = '#efb274';
  for (const [x, y] of active) {
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function photo(ctx, image, x, y, side, glow, tilt = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);
  ctx.shadowBlur = glow ? 12 : 0;
  ctx.shadowColor = '#ffb561';
  ctx.fillStyle = glow ? '#ffd28c' : '#ac825c';
  ctx.fillRect(-side / 2, -side / 2, side, side * 1.08);
  ctx.shadowBlur = 0;
  const pixel = side > 50 ? 2 : 1;
  const inner = side - 2 * pixel;
  if (image.complete && image.naturalWidth) {
    const crop = Math.min(image.naturalWidth, image.naturalHeight);
    ctx.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2, crop, crop,
      -side / 2 + pixel, -side / 2 + pixel, inner, inner);
  } else {
    ctx.fillStyle = '#503325';
    ctx.fillRect(-side / 2 + pixel, -side / 2 + pixel, inner, inner);
  }
  ctx.restore();
}

function memoryTree(ctx, images, spread, spin, zoom, selected, detail) {
  const centerX = 271;
  const centerY = 83;
  for (const [t, band, jitter, light] of particles) {
    const phase = t * 26 + spin + (band - .5) * 1.4;
    const treeX = Math.sin(phase) * t * 50 + (jitter - .5) * 11;
    const treeY = t * 109 - 54 + Math.cos(phase) * t * 10;
    const angle = band * Math.PI * 2 + t * 3;
    const galaxyX = Math.cos(angle) * (10 + t * 65);
    const galaxyY = Math.sin(angle) * (7 + t * 32) + galaxyX * .22 + (jitter - .5) * 22;
    const x = centerX + mix(treeX * zoom, galaxyX, spread);
    const y = centerY + mix(treeY * zoom, galaxyY, spread);
    ctx.globalAlpha = .23 + light * .74;
    ctx.fillStyle = light > .72 ? '#fff3d1' : '#e5a558';
    ctx.beginPath();
    ctx.arc(x, y, .45 + light ** 2 * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1 - spread;
  ctx.fillStyle = '#fff2cd';
  ctx.shadowBlur = 12;
  ctx.shadowColor = '#ffc76e';
  ctx.beginPath();
  ctx.arc(centerX, centerY - 56 * zoom, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;

  for (let i = 0; i < images.length; i++) {
    const isSelected = i === selected;
    const angle = spin + i * 2.4;
    const treeX = Math.sin(angle) * (12 + i * 10) * zoom;
    const treeY = (-19 + i * 26) * zoom;
    photo(ctx, images[i], centerX + mix(treeX, (i - 1) * 35, spread),
      mix(centerY + treeY, 146, spread), mix(16 + i * 3, isSelected ? 29 : 23, spread),
      isSelected, Math.sin(angle) * .18 * (1 - spread));
  }
  if (detail > 0) {
    ctx.fillStyle = 'rgba(12, 10, 16, ' + (detail * .66) + ')';
    ctx.fillRect(187, 4, 169, 168);
    ctx.globalAlpha = detail;
    photo(ctx, images[selected], centerX, 79, 22 + detail * 83, true);
    ctx.globalAlpha = 1;
  }
}

function illustrate(ctx, images, kind, progress) {
  ctx.clearRect(0, 0, 360, 184);
  ctx.strokeStyle = '#c6a47a38';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(180, 10);
  ctx.lineTo(180, 162);
  ctx.stroke();

  const change = ease((progress - .14) / .4);
  const wave = cycle(progress);
  const slide = mix(-22, 22, wave);
  let from = fist, to = palm, amount = change, handSlide = 0, cue;
  let spread = change, spin = 0, zoom = 1, selected = -1, detail = 0;

  if (kind === 'browse') {
    from = to = relaxed;
    handSlide = slide;
    cue = 'move';
    spread = 1;
    selected = Math.round(wave * 2);
  } else if (kind === 'photo' || kind === 'zoom') {
    from = pinch;
    to = openPinch;
    amount = wave;
    cue = 'pinch';
    if (kind === 'photo') {
      spread = 1;
      selected = 1;
      detail = ease((wave - .27) / .52);
    } else {
      spread = 0;
      zoom = 1 + wave * .28;
    }
  } else if (kind === 'gather') {
    from = palm;
    to = fist;
    spread = 1 - change;
  } else if (kind === 'rotate') {
    from = to = point;
    handSlide = slide;
    cue = 'move';
    spread = 0;
    spin = mix(-1.55, 1.55, wave);
  }
  hand(ctx, from, to, amount, handSlide, cue);
  memoryTree(ctx, images, spread, spin, zoom, selected, detail);
}

export function mountGestureGuide(root, {finish, finishLabel}) {
  const canvas = root.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const previous = root.querySelector('.guide-previous');
  const next = root.querySelector('.guide-next');
  const playback = root.querySelector('.guide-playback');
  const progress = root.querySelector('.guide-progress');
  const heading = root.querySelector('h3');
  const description = root.querySelector('.guide-step p');
  const images = [1, 2, 3].map(i => {
    const image = new Image();
    image.src = '/assets/memory-' + i + '.jpg';
    return image;
  });

  let index = 0;
  let playing = Boolean(ctx) && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let elapsed = 0, previousTime, frame;
  ctx?.scale(2, 2);
  if (!ctx) root.querySelector('.guide-stage').hidden = true;

  function draw() {
    if (ctx) illustrate(ctx, images, steps[index].kind, elapsed / 3600);
  }

  function tick(time) {
    if (previousTime !== undefined) elapsed = (elapsed + Math.min(80, time - previousTime)) % 3600;
    previousTime = time;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function updatePlayback() {
    playback.textContent = playing ? '暂停示范' : '播放示范';
    cancelAnimationFrame(frame);
    previousTime = undefined;
    if (playing) frame = requestAnimationFrame(tick);
    else draw();
  }

  function render() {
    const step = steps[index];
    progress.textContent = (index + 1) + ' / ' + steps.length;
    heading.textContent = step.title;
    description.textContent = step.text;
    const isFirst = index === 0;
    if (isFirst && document.activeElement === previous) next.focus();
    previous.disabled = isFirst;
    next.textContent = index === steps.length - 1 ? finishLabel : '下一步';
    elapsed = playing ? 0 : 1620;
    updatePlayback();
  }

  for (const image of images) image.onload = draw;
  previous.addEventListener('click', () => { index--; render(); });
  next.addEventListener('click', () => {
    if (index === steps.length - 1) finish();
    else { index++; render(); }
  });
  root.querySelector('.guide-skip')?.addEventListener('click', finish);
  playback.addEventListener('click', () => {
    playing = !playing;
    updatePlayback();
  });
  render();

  return () => {
    cancelAnimationFrame(frame);
    for (const image of images) image.onload = null;
  };
}
