const TAU = Math.PI * 2;
const ROW_PADDING = 12;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
const mix = (from, to, amount) => from + (to - from) * amount;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function ribbonAt(t) {
  const angle = 1.37 + TAU * (3.94 * t + .17 * t * t
    + .19 * Math.sin(t * TAU * 1.06) - .053 * Math.sin(t * TAU * 2.53 + .4));
  const radius = .02 + 2.78 * t ** 1.14
    + t * (.21 * Math.sin(t * TAU * 2.12 - .35) + .15 * Math.cos(angle + .9));
  const y = 3.85 - t * 7.37 + .13 * t * Math.sin(angle * .83);
  const driftX = .21 * Math.sin(t * TAU * 1.04) * Math.sqrt(t);
  const driftZ = .11 * Math.sin(t * TAU * 1.66) * Math.sqrt(t);
  const density = clamp(.51 + .24 * Math.sin(t * TAU * 7.7 + .52)
    + .18 * Math.cos(t * TAU * 3.2 - 1.2) + .12 * Math.sin(t * TAU * 16.9), .12, 1);
  return {angle, radius, y, driftX, driftZ, density};
}

const GALAXY_ARMS = [[.42, 1.15], [2.84, .94], [4.53, .66]];

function galaxyPosition(random, normal) {
  const layer = random();
  let x, y, z, light;
  if (layer < .54) {
    const [phase, length] = GALAXY_ARMS[layer < .26 ? 0 : layer < .46 ? 1 : 2];
    const radius = random() ** .68 * length;
    const curl = phase + 4.75 * radius + .42 * Math.sin(radius * 9) + normal() * (.12 + radius * .20);
    const orbit = Math.sin(curl) * radius;
    x = Math.cos(curl) * radius + normal() * .050;
    y = orbit * .44 + normal() * (.052 + radius * .091);
    z = orbit * .89 + normal() * .12;
    light = .66 + random() ** .75 * .77;
  } else if (layer < .83) {
    const tail = random() * 2 - 1;
    x = tail * 1.12 + normal() * .12;
    y = .12 * Math.sin(tail * 4.6) + .09 * Math.sin(tail * 9.4 + .6) + normal() * (.11 + .16 * (1 - Math.abs(tail)));
    z = normal() * (.25 + .24 * Math.abs(tail)) + .14 * Math.sin(tail * 5);
    light = .33 + random() ** 1.07 * .83;
  } else {
    x = normal() * .64;
    y = normal() * .43;
    z = normal() * .60;
    light = .28 + random() ** 2 * .86;
  }
  // Keep outlying stars loose without pushing them against the viewport edge.
  const soften = value => value / (1 + Math.abs(value) ** 6) ** (1 / 6);
  return {
    x: soften(x * .87 - y * .49 - .052),
    y: soften(x * .49 + y * .87 + .049),
    z: soften(z),
    light,
  };
}

function makeParticles(total) {
  const random = seeded(414);
  const scatterRandom = seeded(9242);
  const normal = () => (random() + random() + random() + random() - 2) * 1.73;
  const scatterNormal = () => (scatterRandom() + scatterRandom() + scatterRandom() + scatterRandom() - 2) * 1.73;
  const particles = [];
  for (let i = 0; i < total; i++) {
    const t = random() ** .86;
    const ribbon = ribbonAt(t);
    let {angle, radius, y, driftX, driftZ} = ribbon;
    const layer = random();
    const grain = random();
    const variation = random();
    let size;
    if (grain < .61) size = .13 + .38 * variation;
    else if (grain < .94) size = .50 + .83 * variation ** 1.53;
    else if (grain < .994) size = 1.11 + 1.05 * variation ** 1.72;
    else size = 2.22 + 1.47 * variation ** 1.45;

    let alpha, flow;
    let warmth = random();
    if (layer < .69 && random() < .39 + .60 * ribbon.density) {
      const branch = random();
      const width = (.12 + t * .68) * (.82 + .33 * Math.sin(t * TAU * 2.7 + .7));
      if (branch < .52) {
        angle += normal() * .051;
        radius += normal() * width * .083;
        y += normal() * (.026 + width * .053);
        alpha = (.34 + random() * .57) * (.58 + ribbon.density * .60);
        flow = .008;
      } else if (branch < .87) {
        angle += normal() * .29;
        radius += normal() * width * .44;
        y += normal() * (.07 + width * .25);
        alpha = (.19 + random() * .51) * (.50 + ribbon.density * .55);
        flow = .024;
      } else {
        const peel = Math.sin(t * TAU * 3.4 + .6) * width;
        angle += .24 * Math.sin(t * TAU * 2.6) + normal() * .12;
        radius += peel * .78 + normal() * width * .17;
        y -= Math.abs(peel) * .59 - normal() * .073;
        alpha = (.17 + random() * .42) * (.65 + ribbon.density * .45);
        flow = .037;
      }
      warmth = .25 + warmth * .75;
    } else if (layer < .88) {
      angle += normal() * 1.83;
      radius *= .62 + random() * .61;
      radius += normal() * (.13 + t * .23);
      y += normal() * (.06 + t * .23);
      alpha = .11 + random() ** 1.8 * .46;
      flow = .034 + random() * .045;
    } else {
      angle = 1.05 + t * TAU + normal() * .29;
      const arc = random() < .56;
      radius = arc ? 2.61 + .19 * Math.sin(angle * 2 + .47) + normal() * .22 : .64 + random() ** .57 * 2.56;
      y = -3.65 + normal() * (.075 + .16 * random()) + .07 * Math.sin(angle * 2);
      driftX = .04;
      driftZ = 0;
      alpha = (.09 + random() ** 1.5 * .42) * (.79 + .21 * Math.sin(angle * 3));
      flow = .014;
    }
    if (grain >= .994) {
      alpha = .43 + random() * .40;
      warmth = .68 + random() * .32;
    }
    particles.push({
      x: radius * Math.sin(angle) + driftX, y, z: radius * Math.cos(angle) + driftZ,
      galaxy: galaxyPosition(scatterRandom, scatterNormal),
      size, alpha: Math.min(alpha, 1), warmth, flow, phase: random() * TAU,
    });
  }
  return particles;
}

function spreadBounds(width, height) {
  return {x: Math.min(width * .52, 536), y: height * .46, centerY: height * .42};
}

const galaxySway = time => .26 * Math.sin(time * .29) + .07 * Math.sin(time * .61);

function makeSky(canvas) {
  const ctx = canvas.getContext('2d');
  const background = document.createElement('canvas');
  let width = 0, height = 0, density = 1, flakes = [];
  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    density = Math.min(devicePixelRatio || 1, 1.55);
    canvas.width = background.width = Math.round(width * density);
    canvas.height = background.height = Math.round(height * density);
    const bg = background.getContext('2d');
    bg.setTransform(density, 0, 0, density, 0, 0);
    const random = seeded(918);
    const fog = bg.createRadialGradient(width * .8, height * .24, 0, width * .8, height * .24, height * .47);
    fog.addColorStop(0, '#53658a17');
    fog.addColorStop(1, '#53658a00');
    bg.fillStyle = fog;
    bg.fillRect(0, 0, width, height);
    for (let i = 0; i < Math.min(2450, Math.floor(width * 2.75)); i++) {
      const x = random() * width;
      const cloud = i % 3 === 0;
      const y = cloud ? height * (1.05 - x / width * .90 + (random() + random() - 1) * .25) : random() * height;
      const size = .27 + random() ** 6 * 1.13;
      const alpha = .05 + random() ** 3 * (cloud ? .31 : .66);
      bg.fillStyle = `rgba(${cloud ? '169,189,235' : '255,222,186'},${alpha})`;
      bg.beginPath();
      bg.arc(x, y, size, 0, TAU);
      bg.fill();
      if (size > 1.28 && i % 4 === 0) {
        const aura = bg.createRadialGradient(x, y, 0, x, y, 10);
        aura.addColorStop(0, '#ffe0b27a');
        aura.addColorStop(1, '#ffe0b200');
        bg.fillStyle = aura;
        bg.fillRect(x - 10, y - 10, 20, 20);
        bg.fillStyle = '#ffdbb091';
        bg.fillRect(x - 3, y, 6, .55);
        bg.fillRect(x, y - 3, .55, 6);
      }
    }
    const glow = bg.createRadialGradient(width * .5, height * .92, 0, width * .5, height * .92, width * .55);
    glow.addColorStop(0, '#ad624715');
    glow.addColorStop(1, '#ad624700');
    bg.fillStyle = glow;
    bg.fillRect(0, height * .6, width, height * .4);
    flakes = Array.from({length: Math.min(85, 30 + width / 15)}, () => [random(), random(), random(), random()]);
  }
  return {
    resize,
    draw(time) {
      if (!width || !height) return;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(background, 0, 0);
      ctx.setTransform(density, 0, 0, density, 0, 0);
      for (const [x, y, s, phase] of flakes) {
        const px = x * width + Math.sin(time * .25 + phase * TAU) * 16;
        const py = (y * height + time * (9 + s * 24)) % height;
        ctx.fillStyle = `rgba(241,227,220,${.13 + s * .29})`;
        ctx.beginPath();
        ctx.arc(px, py, .42 + s * 1.23, 0, TAU);
        ctx.fill();
      }
    },
  };
}

function makeThree(T, canvas, particles) {
  const renderer = new T.WebGLRenderer({canvas, alpha: true, powerPreference: 'low-power'});
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, .1, 80);
  camera.position.set(0, 2.25, 18);
  camera.lookAt(0, 0, 0);
  const group = new T.Group();
  scene.add(group);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(particles.flatMap(p => [p.x,p.y,p.z]), 3));
  geometry.setAttribute('scattered', new T.Float32BufferAttribute(particles.flatMap(({galaxy:g}) => [g.x,g.y,g.z,g.light]), 4));
  geometry.setAttribute('detail', new T.Float32BufferAttribute(particles.flatMap(p => [p.size,p.alpha,p.warmth,p.phase]), 4));
  geometry.setAttribute('flow', new T.Float32BufferAttribute(particles.map(p => p.flow), 1));
  const uniforms = {
    time: {value: 0}, density: {value: 1}, pointScale: {value: 1},
    dispersion: {value: 0}, scatterExtent: {value: new T.Vector2()},
    scatterOffset: {value: 0}, scatterTurn: {value: new T.Vector2()},
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    vertexShader: `
      uniform float time, density, pointScale, dispersion, scatterOffset;
      uniform vec2 scatterExtent, scatterTurn;
      attribute vec4 scattered;
      attribute vec4 detail;
      attribute float flow;
      varying vec3 vColor;
      varying float vAlpha, vFlare;
      void main() {
        float beat = sin(time * (.54 + detail.z * 1.28) + detail.w + position.y * 1.3);
        float flicker = .74 + .26 * beat;
        vec3 p = position;
        float current = sin(detail.w + p.y * 1.7 + time * .75) * flow;
        p.xz += vec2(p.z - p.x * .45, -p.x - p.z * .45) * current;
        p.y += (flow * .81 + .013) * sin(time * .82 + detail.w);
        vec4 mv = modelViewMatrix * vec4(p, 1.);
        float cloudX = scattered.x * scatterTurn.x + scattered.z * scatterTurn.y;
        float cloudZ = scattered.z * scatterTurn.x - scattered.x * scatterTurn.y;
        vec2 drifting = vec2(cloudX, scattered.y + cloudZ * .19);
        drifting += (.018 + abs(cloudZ) * .027) * vec2(sin(time * .61 + detail.w), cos(time * .39 + detail.w));
        vec2 galaxy = drifting * (1. + cloudZ * .12) * scatterExtent;
        vec3 cloud = vec3(galaxy.x, galaxy.y + scatterOffset, -18. + cloudZ * 4.1);
        float arc = sin(dispersion * 3.14159) * scattered.z;
        mv.xyz = mix(mv.xyz, cloud, dispersion) + vec3(.12, .30, .19) * arc;
        gl_Position = projectionMatrix * mv;
        vFlare = smoothstep(1.85, 3.3, detail.x);
        gl_PointSize = max(1.2, (detail.x * 4.5 + .93) * density * pointScale * (1. + (mv.z + 18.) * .055) * (1. + beat * .12 * vFlare));
        vColor = mix(vec3(.69,.74,.94), vec3(1.,.58,.28), smoothstep(.06,.56,detail.z));
        vColor = mix(vColor, vec3(1.,.94,.78), smoothstep(.56,.99,detail.z));
        vec3 nebula = mix(vec3(.48,.67,1.), vec3(.98,.70,.53), smoothstep(.31,.76,detail.z));
        vColor = mix(vColor, nebula, dispersion * (.39 + abs(cloudZ) * .27));
        float cloudLight = (.28 + detail.y * .91) * scattered.w;
        vAlpha = mix(detail.y, cloudLight, dispersion) * flicker * clamp(1. + (mv.z + 18.) * .13, .58, 1.31);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha, vFlare;
      void main() {
        vec2 p = (gl_PointCoord - .5) * 2.;
        float radius2 = dot(p, p);
        float edge = 1. - smoothstep(.57, 1., radius2);
        float core = exp(-radius2 * 22.);
        float aura = exp(-radius2 * 4.8) * edge;
        float rays = (exp(-abs(p.x) * 22.) + exp(-abs(p.y) * 29.)) * exp(-radius2 * 3.6) * edge;
        gl_FragColor = vec4(vColor, vAlpha * (.96 * core + .23 * aura + vFlare * .23 * rays));
      }`,
  });
  const points = new T.Points(geometry, material);
  points.frustumCulled = false;
  group.add(points);
  const vector = new T.Vector3();
  let width, height, bounds, baseScale;
  return {
    resize(w, h, scale) {
      width = w;
      height = h;
      bounds = spreadBounds(w, h);
      baseScale = scale;
      const density = Math.min(devicePixelRatio || 1, 1.75);
      renderer.setPixelRatio(density);
      renderer.setSize(width, height, false);
      camera.left = -width / (2 * scale);
      camera.right = width / (2 * scale);
      camera.top = height / (2 * scale);
      camera.bottom = -height / (2 * scale);
      camera.updateProjectionMatrix();
      uniforms.density.value = density;
    },
    draw(time, angle, pitch, zoom, spread, dispersion) {
      camera.zoom = zoom;
      camera.updateProjectionMatrix();
      group.rotation.set(pitch, angle, 0);
      group.scale.set(spread, 1, spread);
      uniforms.time.value = time;
      uniforms.pointScale.value = Math.sqrt(mix(zoom, 1.1, dispersion));
      uniforms.dispersion.value = dispersion;
      uniforms.scatterExtent.value.set(bounds.x / (baseScale * zoom), bounds.y / (baseScale * zoom));
      uniforms.scatterOffset.value = (height / 2 - bounds.centerY) / (baseScale * zoom);
      const sway = galaxySway(time);
      uniforms.scatterTurn.value.set(Math.cos(sway), Math.sin(sway));
      renderer.render(scene, camera);
    },
    project(point) {
      vector.set(point.x, point.y, point.z).applyMatrix4(group.matrixWorld).project(camera);
      return {x: (vector.x + 1) * width / 2, y: (1 - vector.y) * height / 2};
    },
  };
}

function makeCanvas(canvas, particles) {
  const ctx = canvas.getContext('2d');
  let w, h, scale, zoom, spread, bounds, cosYaw, sinYaw, cosPitch, sinPitch;
  const dots = [
    ['#e1eaff', '#a3b6ed9c', '#91a9d521'],
    ['#fff2d9', '#ffb776a6', '#ff9d542c'],
    ['#fff9e8', '#ffe1ab9e', '#ffd1882d'],
  ].map(([core, bright, edge]) => {
    const dot = document.createElement('canvas');
    dot.width = dot.height = 32;
    const brush = dot.getContext('2d');
    const glow = brush.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, core);
    glow.addColorStop(.19, bright);
    glow.addColorStop(.56, edge);
    glow.addColorStop(1, '#0000');
    brush.fillStyle = glow;
    brush.fillRect(0, 0, 32, 32);
    return dot;
  });
  function project(p) {
    const rx = (p.x * cosYaw + p.z * sinYaw) * spread;
    const rz = (p.z * cosYaw - p.x * sinYaw) * spread;
    const ty = p.y * cosPitch - rz * sinPitch;
    const tz = p.y * sinPitch + rz * cosPitch;
    return {x: w / 2 + rx * scale * zoom, y: h / 2 - (ty * .992 - tz * .124) * scale * zoom};
  }
  return {
    resize(width, height, baseScale) {
      w = width;
      h = height;
      scale = baseScale;
      bounds = spreadBounds(width, height);
      const density = Math.min(devicePixelRatio || 1, 1.5);
      canvas.width = Math.round(w * density);
      canvas.height = Math.round(h * density);
      ctx.setTransform(density, 0, 0, density, 0, 0);
    },
    draw(time, turn, pitch, magnification, expansion, dispersion) {
      cosYaw = Math.cos(turn);
      sinYaw = Math.sin(turn);
      cosPitch = Math.cos(pitch);
      sinPitch = Math.sin(pitch);
      zoom = magnification;
      spread = expansion;
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'lighter';
      const pointScale = Math.sqrt(mix(zoom, 1.1, dispersion));
      const sway = galaxySway(time);
      const cosSway = Math.cos(sway);
      const sinSway = Math.sin(sway);
      const arc = Math.sin(dispersion * Math.PI);
      for (let index = 0; index < particles.length; index += 3) {
        const p = particles[index];
        const pos = project(p);
        const g = p.galaxy;
        const depth = g.z * cosSway - g.x * sinSway;
        const perspective = 1 + depth * .12;
        const drift = .018 + Math.abs(depth) * .027;
        const dx = g.x * cosSway + g.z * sinSway + drift * Math.sin(time * .61 + p.phase);
        const dy = g.y + depth * .19 + drift * Math.cos(time * .39 + p.phase);
        const x = mix(pos.x, w / 2 + dx * bounds.x * perspective, dispersion) + arc * g.z * scale * .12;
        const y = mix(pos.y, bounds.centerY - dy * bounds.y * perspective, dispersion) - arc * g.z * scale * .30;
        const radius = (.66 + p.size * 2.35) * pointScale * mix(1, perspective, dispersion);
        const shimmer = Math.sin(time * (.54 + p.warmth * 1.28) + p.phase + p.y * 1.3);
        const palette = p.warmth < mix(.27, .49, dispersion) ? 0 : p.warmth < .68 ? 1 : 2;
        ctx.globalAlpha = Math.min(1, mix(p.alpha, (.28 + p.alpha * .91) * g.light, dispersion) * (.74 + .26 * shimmer));
        ctx.drawImage(dots[palette], x - radius, y - radius, radius * 2, radius * 2);
      }
      ctx.globalAlpha = 1;
    },
    project,
  };
}

const cardSlots = [
  [2.17, 1.55, -.93, -8, .73], [1.14, 1.9, .91, 10, .87],
  [-.13, 2.07, -.94, -8, 1.1], [-1.75, 2.32, .67, 8, 1.03],
  [-2.4, 2.41, -1.05, -8, .83], [-.91, 2.43, 1.24, 9, .73],
  [.44, 1.82, -1.96, 8, .76], [-2.92, 2.7, 1.00, -8, .95],
  [-1.04, 2.15, -1.98, -6, .79], [.89, 1.46, 2.03, 5, .66],
];

function photoRow(count, width, height) {
  const size = clamp(Math.min(width * .16, height * .152), 39, 75);
  const gap = width < 550 ? 10 : 13;
  const contentWidth = size * count + gap * Math.max(0, count - 1) + ROW_PADDING * 2;
  const viewport = Math.max(0, Math.min(contentWidth, width - 18, 845));
  return {
    size, gap, viewport, contentWidth,
    startX: (width - viewport) / 2 + ROW_PADDING + size / 2,
    y: height - 18 - size * 1.06 / 2,
  };
}

export function setupScene(openMemory) {
  const stage = document.querySelector('#stage');
  let canvas = document.querySelector('#tree');
  const star = document.querySelector('#tree-star');
  const ornaments = document.querySelector('#ornaments');
  const strip = document.querySelector('#memory-strip');
  const zoomLabel = document.querySelector('#zoom-reset');
  const spreadButton = document.querySelector('#spread-toggle');
  const sky = makeSky(document.querySelector('#sky'));
  const particles = makeParticles(innerWidth < 620 ? 12500 : 17600);
  const contacts = new Map();
  let visual, cards = [], row, width, height, baseScale, docked = false, rowScroll = 0;
  let angle = .04, turn = angle, zoom = 1, targetZoom = 1;
  let pitch = 0, targetPitch = 0;
  let dispersion = 0, targetDispersion = 0;
  let previous, moved = false, suppressUntil = 0, lastActivity = 0;
  let selectedId = '', highlightedId = '', lastFrame = 0, lastSnow = 0;

  function setZoom(value) {
    targetZoom = clamp(value, .72, 1.62);
    const percent = `${Math.round(targetZoom * 100)}%`;
    if (zoomLabel.textContent !== percent) zoomLabel.textContent = percent;
    lastActivity = performance.now();
  }

  function highlightPhoto(id = '') {
    highlightedId = id;
    for (const {button, memory} of cards) {
      const highlighted = memory.id === id;
      button.classList.toggle('highlighted', highlighted);
      if (highlighted) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    }
  }

  function focusPhoto(step) {
    if (!docked || targetDispersion !== 1 || !cards.length) return null;
    const current = cards.findIndex(card => card.memory.id === highlightedId);
    const stride = row.size + row.gap;
    const firstVisible = Math.max(0, Math.floor((strip.scrollLeft + stride * .52) / stride));
    const next = clamp((current < 0 ? firstVisible : current) + step, 0, cards.length - 1);
    if (next !== current) {
      highlightPhoto(cards[next].memory.id);
      const left = next * stride + ROW_PADDING;
      const right = left + row.size;
      const offset = strip.scrollLeft;
      let target = offset;
      if (left - ROW_PADDING < offset) target = left - ROW_PADDING;
      else if (right + ROW_PADDING > offset + row.viewport) target = right + ROW_PADDING - row.viewport;
      if (target !== offset) strip.scrollTo({left: target, behavior: reduceMotion ? 'auto' : 'smooth'});
    }
    return {position: next + 1, total: cards.length};
  }

  function openHighlightedPhoto() {
    if (!docked || targetDispersion !== 1 || !highlightedId) return false;
    const card = cards.find(({memory}) => memory.id === highlightedId);
    if (!card) return false;
    openMemory(card.memory, card.button);
    return true;
  }

  function setDispersed(expanded) {
    if (expanded === (targetDispersion === 1)) return;
    targetDispersion = Number(expanded);
    if (!expanded) highlightPhoto();
    if (!expanded && docked) {
      rowScroll = strip.scrollLeft;
      const focused = document.activeElement;
      for (const {button} of cards) {
        button.style.visibility = 'hidden';
        ornaments.append(button);
      }
      docked = false;
      strip.hidden = true;
      delete stage.dataset.docked;
      if (ornaments.contains(focused)) focused.focus({preventScroll: true});
    } else if (expanded && dispersion === 0) rowScroll = 0;
    spreadButton.setAttribute('aria-pressed', String(expanded));
    spreadButton.textContent = expanded ? '聚拢' : '散开';
    lastActivity = performance.now();
  }
  spreadButton.addEventListener('click', () => setDispersed(targetDispersion === 0));

  function sizeRow() {
    row = photoRow(cards.length, width, height);
    strip.style.width = `${row.viewport}px`;
    strip.style.setProperty('--row-card-size', `${row.size}px`);
    strip.style.setProperty('--row-gap', `${row.gap}px`);
    rowScroll = clamp(rowScroll, 0, Math.max(0, row.contentWidth - row.viewport));
  }

  function dockCards() {
    const focused = document.activeElement;
    for (const {button} of cards) {
      button.removeAttribute('style');
      strip.append(button);
    }
    docked = true;
    strip.hidden = !cards.length;
    stage.dataset.docked = 'true';
    strip.scrollLeft = rowScroll;
    if (strip.contains(focused)) focused.focus({preventScroll: true});
  }

  function resize() {
    const box = stage.getBoundingClientRect();
    width = box.width;
    height = box.height;
    baseScale = Math.min(height * .88 / 8.1, width / 6.64, 109);
    sizeRow();
    visual?.resize(width, height, baseScale);
    sky.resize();
  }

  function fallback() {
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    canvas = replacement;
    visual = makeCanvas(canvas, particles);
    resize();
  }

  const ready = import('/assets/three.module.js').then(T => {
    visual = makeThree(T, canvas, particles);
    canvas.addEventListener('webglcontextlost', event => { event.preventDefault(); fallback(); }, {once: true});
    resize();
  }).catch(fallback);
  new ResizeObserver(resize).observe(stage);
  resize();

  stage.addEventListener('pointerdown', event => {
    if (event.target.closest('#zoom-panel, #memory-strip') || event.button > 0) return;
    if (contacts.size === 0) moved = false;
    contacts.set(event.pointerId, {x: event.clientX, y: event.clientY});
    previous = null;
  });
  window.addEventListener('pointermove', event => {
    const old = contacts.get(event.pointerId);
    if (!old) return;
    const point = {x: event.clientX, y: event.clientY};
    if (!moved && contacts.size === 1 && Math.hypot(old.x - point.x, old.y - point.y) < 7) return;
    contacts.set(event.pointerId, point);
    moved = true;
    lastActivity = performance.now();
    stage.classList.add('dragging');
    if (contacts.size === 1) {
      turn += (point.x - old.x) * .0115 + (point.y - old.y) * .0022;
      return;
    }
    const [a,b] = contacts.values();
    const distance = Math.hypot(a.x - b.x, a.y - b.y);
    const center = (a.x + b.x) / 2;
    if (previous && previous.distance > 0) {
      setZoom(targetZoom * distance / previous.distance);
      turn += (center - previous.center) * .009;
    }
    previous = {distance, center};
  });
  function endPointer(event) {
    if (!contacts.delete(event.pointerId)) return;
    if (moved) suppressUntil = performance.now() + 300;
    previous = null;
    if (contacts.size === 0) stage.classList.remove('dragging');
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);
  window.addEventListener('blur', () => { contacts.clear(); previous = null; stage.classList.remove('dragging'); });
  stage.addEventListener('wheel', event => {
    if (event.target.closest('#zoom-panel, #memory-strip')) return;
    event.preventDefault();
    setZoom(targetZoom * Math.exp(-event.deltaY * .0013));
  }, {passive: false});

  strip.addEventListener('wheel', event => {
    if (strip.scrollWidth <= strip.clientWidth || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    event.preventDefault();
    strip.scrollLeft += event.deltaY;
  }, {passive: false});

  function updateCards(memories) {
    const visible = memories.slice(0, cardSlots.length);
    if (visible.length === cards.length && visible.every((memory, index) => memory.id === cards[index].memory.id)) return;
    const parent = docked ? strip : ornaments;
    const offset = docked ? strip.scrollLeft : rowScroll;
    parent.replaceChildren();
    cards = visible.map((memory, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'ornament';
      if (!docked) button.style.visibility = 'hidden';
      button.setAttribute('aria-label', `打开记忆：${memory.caption.slice(0, 30)}`);
      const img = new Image();
      img.alt = '';
      img.decoding = 'async';
      img.src = memory.photo;
      button.append(img);
      button.addEventListener('click', event => {
        if (event.detail && performance.now() < suppressUntil) return;
        openMemory(memory, button);
      });
      parent.append(button);
      return {button, memory, slot: cardSlots[index]};
    });
    if (highlightedId) highlightPhoto(cards.some(({memory}) => memory.id === highlightedId) ? highlightedId : '');
    rowScroll = offset;
    sizeRow();
    if (docked) {
      strip.hidden = !cards.length;
      strip.scrollLeft = rowScroll;
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (document.hidden || now - lastFrame < 16) return;
    const dt = Math.min(now - (lastFrame || now), 45) / 1000;
    lastFrame = now;
    const time = reduceMotion ? 0 : now / 1000;
    if (now - lastSnow > 34 || !lastSnow) {
      sky.draw(time);
      lastSnow = now;
    }
    if (!visual || !height || !width) return;
    if (!reduceMotion && targetDispersion === 0 && contacts.size === 0 && now - lastActivity > 3300 && !selectedId) turn += dt * .094;
    const ease = reduceMotion ? 1 : 1 - Math.exp(-dt * 12);
    angle += (turn - angle) * ease;
    pitch += (targetPitch - pitch) * ease;
    zoom += (targetZoom - zoom) * ease;
    dispersion = mix(dispersion, targetDispersion, reduceMotion ? 1 : 1 - Math.exp(-dt * 5.8));
    if (Math.abs(dispersion - targetDispersion) < .002) dispersion = targetDispersion;
    const spread = 1 + (zoom - 1) * .38;
    visual.draw(time, angle, pitch, zoom, spread, dispersion);
    const top = visual.project({x: 0, y: 3.97, z: 0});
    star.style.transform = `translate3d(${top.x}px,${top.y}px,0) scale(${clamp(baseScale / 64, .63, 1.22)})`;
    star.style.opacity = String(1 - dispersion);
    ornaments.style.setProperty('--tether-opacity', String(1 - dispersion));
    if (dispersion === 1 && !docked) dockCards();
    if (docked) return;
    for (const [index, {button, memory, slot}] of cards.entries()) {
      const [y, radius, azimuth, tilt, size] = slot;
      const point = {x: Math.sin(azimuth) * radius, y: y + Math.sin(time * .68 + azimuth) * .055, z: Math.cos(azimuth) * radius};
      const pos = visual.project(point);
      const flatX = row.startX + index * (row.size + row.gap) - rowScroll;
      pos.x = mix(pos.x, flatX, dispersion);
      pos.y = mix(pos.y, row.y, dispersion);
      const depth = Math.cos(azimuth + angle);
      const selected = memory.id === selectedId;
      const cardWidth = mix(clamp(baseScale * 1.08, 42, 85) * size, row.size, dispersion);
      const scale = mix(zoom * (.825 + 0.23 * depth), 1, dispersion) * (selected ? 1.12 : 1);
      button.style.setProperty('--width', `${cardWidth}px`);
      button.style.opacity = selected ? 1 : mix(.77 + .23 * depth, 1, dispersion);
      button.style.zIndex = Math.round(21 + depth * 17);
      button.style.visibility = pos.x < 12 || pos.x > width - 12 || pos.y < 10 || pos.y > height - 10 ? 'hidden' : 'visible';
      const rotation = (1 - dispersion) * (tilt + Math.sin(time * .54 + azimuth) * 3);
      button.style.transform = `translate3d(${pos.x}px,${pos.y}px,0) translate(-50%,-50%) rotate(${rotation}deg) scale(${scale})`;
      button.classList.toggle('selected', selected);
    }
  }
  requestAnimationFrame(frame);
  return {
    ready,
    updateCards,
    selected(id = '') {
      selectedId = id;
      for (const card of cards) card.button.classList.toggle('selected', card.memory.id === id);
    },
    rotate() { turn += Math.PI / 2; lastActivity = performance.now(); },
    rotateByFinger(x, y) {
      if (targetDispersion || dispersion > .08) return;
      turn += x * 7.4;
      targetPitch = clamp(targetPitch + y * 1.35, -.29, .29);
      lastActivity = performance.now();
    },
    zoomBy(amount) { setZoom(targetZoom + amount); },
    zoomTo: setZoom,
    currentZoom: () => targetZoom,
    setDispersed,
    isDispersed: () => targetDispersion === 1,
    focusPhoto,
    openHighlightedPhoto,
    clearPhotoFocus: () => highlightPhoto(),
  };
}
