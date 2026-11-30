const MODEL = '/assets/gesture-recognizer.task';
const WASM = '/assets/vision-wasm';
const FINGERS = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
const SUPPORTED = ['Open_Palm', 'Closed_Fist', 'Pointing_Up'];
const PHOTO_STEP = .075;
const PALM_LANDMARKS = [0, 5, 9, 13, 17];
const PINCH_NEAR = .49;
const PINCH_WIDE = .73;
const ROTATION_RELEASE_FRAMES = 3;

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

function straightness(a, b, c) {
  const length = distance(a, b) * distance(b, c);
  return length ? ((b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) + (b.z - a.z) * (c.z - b.z)) / length : -1;
}

function fingerBend(hand, [base, joint, tip], palm) {
  return {
    straight: straightness(hand[base], hand[joint], hand[tip]),
    reach: distance(hand[0], hand[tip]) / Math.max(distance(hand[0], hand[joint]), palm * .18),
  };
}

const isExtended = finger => finger.straight > .73 && finger.reach > 1.13;

export function classifyGesture(result) {
  const best = result.gestures?.[0]?.[0];
  if (best?.score >= .54 && SUPPORTED.includes(best.categoryName)) return best.categoryName;
  if (best?.score >= .72 && best.categoryName !== 'None') return '';

  const hand = result.worldLandmarks?.[0] || result.landmarks?.[0];
  if (hand?.length !== 21) return '';
  const palm = distance(hand[0], hand[9]);
  if (!(palm > 0)) return '';
  const thumbOut = distance(hand[4], hand[5]) > palm * .64 && straightness(hand[2], hand[3], hand[4]) > .50;
  const fingers = FINGERS.map(finger => fingerBend(hand, finger, palm));
  const curled = finger => finger.reach < 1.14 && (finger.straight < .67 || finger.reach < .95);
  if (thumbOut && fingers.every(isExtended)) return 'Open_Palm';
  if (!thumbOut && fingers.every(curled)) return 'Closed_Fist';
  if (isExtended(fingers[0]) && fingers.slice(1).every(curled)) return 'Pointing_Up';
  return '';
}

function followScreenPoint(previous, landmark) {
  if (!landmark || !Number.isFinite(landmark.x) || !Number.isFinite(landmark.y)) return null;
  const x = 1 - landmark.x;
  const y = landmark.y;
  if (!previous || Math.hypot(x - previous.x, y - previous.y) > .27) return {x, y, dx: 0, dy: 0};
  const dx = (x - previous.x) * .59;
  const dy = (y - previous.y) * .59;
  if (Math.hypot(dx, dy) < .0028) return {x: previous.x, y: previous.y, dx: 0, dy: 0};
  return {x: previous.x + dx, y: previous.y + dy, dx, dy};
}

function palmCenter(landmarks) {
  if (landmarks?.length !== 21) return null;
  let x = 0;
  let y = 0;
  for (const index of PALM_LANDMARKS) {
    x += landmarks[index].x;
    y += landmarks[index].y;
  }
  return {x: x / PALM_LANDMARKS.length, y: y / PALM_LANDMARKS.length};
}

function rotationPose(result) {
  const hand = result.worldLandmarks?.[0] || result.landmarks?.[0];
  if (hand?.length !== 21) return null;
  const palm = distance(hand[0], hand[9]);
  if (!(palm > 0)) return null;
  const index = fingerBend(hand, FINGERS[0], palm);
  const otherFingers = FINGERS.slice(1).filter(finger => isExtended(fingerBend(hand, finger, palm))).length;
  return {
    canStart: isExtended(index) && otherFingers === 0,
    canHold: index.straight > .51 && index.reach > 1.04,
    palmOpen: isExtended(index) && otherFingers === 3,
  };
}

function measurePinch(result, gesture) {
  const hand = result.worldLandmarks?.[0] || result.landmarks?.[0];
  if (hand?.length !== 21) return null;
  const palm = distance(hand[0], hand[9]);
  if (!(palm > 0)) return null;
  const thumb = hand[4];
  const index = hand[8];
  const gap = distance(thumb, index) / palm;
  const center = {x: (thumb.x + index.x) / 2, y: (thumb.y + index.y) / 2, z: (thumb.z + index.z) / 2};
  const reach = distance(hand[0], center) / palm;
  const offset = distance(hand[5], center) / palm;
  const precise = gap <= PINCH_NEAR && reach >= .89 && offset >= .36;
  // In a fist the fingertips can also touch, but the contact is usually tucked against the knuckles.
  const clearOfFist = gesture !== 'Closed_Fist' || (gap <= .33 && reach >= 1.10 && offset >= .52);
  const touching = gesture !== 'Open_Palm' && precise && clearOfFist;
  const thumbFromPalm = distance(thumb, hand[9]) / palm;
  const thumbFromIndex = distance(thumb, hand[5]) / palm;
  const thumbTucked = thumbFromPalm < .60 && thumbFromIndex < .62;
  const wide = gap >= PINCH_WIDE && gesture !== 'Open_Palm' && gesture !== 'Closed_Fist'
    && thumbFromPalm > .70 && thumbFromIndex > .63 && distance(index, hand[5]) > palm * .55
    && FINGERS.slice(1).filter(finger => isExtended(fingerBend(hand, finger, palm))).length < 2;
  return {gap, touching, thumbTucked, wide};
}

export function createHandActions(scene, report, closePhoto) {
  let candidate = '', repeats = 0, rotation;
  let pinch = null, pinchCandidate = '', pinchFrames = 0, previousMode = null;
  let palmPoint = null, palmTravel = 0;
  let viewingPhoto = false, justOpenedPhoto = false, waitingForRelease = false;
  let closeArmed = false, wideFrames = 0, nearFrames = 0, lostFrames = 0;

  function resetPointing() {
    candidate = '';
    repeats = 0;
  }

  function resetRotation() {
    rotation = {locked: false, tip: null, palm: null, gap: null, firstGap: null, x: 0, y: 0, frames: 0, releaseFrames: 0};
  }
  resetRotation();

  function resetPalm() {
    palmPoint = null;
    palmTravel = 0;
  }

  function resetPhotoClose(armed = false) {
    closeArmed = armed;
    wideFrames = nearFrames = lostFrames = 0;
  }

  function resetPinch() {
    pinch = null;
    pinchCandidate = '';
    pinchFrames = 0;
  }

  function reset() {
    resetPointing();
    resetRotation();
    resetPinch();
    resetPalm();
    resetPhotoClose();
    viewingPhoto = justOpenedPhoto = waitingForRelease = false;
    previousMode = null;
  }

  function beginPinch(direction, gap, zoom, minimum = .72) {
    pinch = {direction, start: gap, span: gap, zoom, minimum, peak: null, nearFrames: 0, opened: false};
  }

  function applyRotation(result, name, measurement) {
    const landmarks = result.landmarks?.[0];
    const pose = rotationPose(result);
    const tip = followScreenPoint(rotation.tip, landmarks?.[8]);

    if (rotation.locked) {
      if (!tip || !pose?.canHold || (name === 'Open_Palm' && pose.palmOpen)) {
        rotation.tip = null;
        if (++rotation.releaseFrames < ROTATION_RELEASE_FRAMES) return true;
        resetRotation();
        report('食指旋转 · 双指缩放');
        return false;
      }
      rotation.releaseFrames = 0;
      rotation.tip = tip;
      scene.rotateByFinger(tip.dx, tip.dy);
      return true;
    }

    if (!tip || !pose?.canStart || measurement?.touching) {
      resetRotation();
      return false;
    }

    const palm = followScreenPoint(rotation.palm, palmCenter(landmarks));
    const previousGap = rotation.gap;
    const gap = Number.isFinite(measurement?.gap) ? measurement.gap : null;
    rotation.tip = tip;
    rotation.palm = palm;
    rotation.gap = gap;
    const horizontal = Math.abs(tip.dx) >= .005 && Math.abs(tip.dx) >= Math.abs(tip.dy) * .85;
    if (!rotation.frames || Math.sign(rotation.x) !== Math.sign(tip.dx)) {
      rotation.firstGap = previousGap;
      rotation.x = rotation.y = rotation.frames = 0;
    }

    // A sideways hand movement stays eligible even if the thumb shifts slightly.
    const palmFollows = palm && Math.sign(palm.dx) === Math.sign(tip.dx) && Math.abs(palm.dx) >= Math.abs(tip.dx) * .40;
    const gapChange = gap !== null && previousGap !== null ? Math.abs(gap - previousGap) : 0;
    const gapTrend = gap !== null && rotation.firstGap !== null && Math.abs(gap - rotation.firstGap) >= .13;
    const scaling = gapChange >= .22 || (!palmFollows && (gapChange >= .09 || gapTrend));
    if (!horizontal || scaling) {
      rotation.x = rotation.y = rotation.frames = 0;
      if (!scaling && !pinch && name === 'Pointing_Up' && measurement?.thumbTucked && Math.abs(tip.dy) >= .005) {
        scene.rotateByFinger(0, tip.dy);
        return true;
      }
      return false;
    }

    rotation.x += tip.dx;
    rotation.y += tip.dy;
    rotation.frames++;
    const magnified = scene.currentZoom() > 1;
    if (rotation.frames >= 2 && Math.abs(rotation.x) >= (magnified ? .024 : .037)) {
      rotation.locked = true;
      resetPinch();
      resetPointing();
      scene.rotateByFinger(rotation.x, rotation.y);
      report('旋转中 · 收回食指切换');
      return true;
    }
    return magnified;
  }

  function resizeTree(measurement) {
    if (pinch.direction === 'open') {
      const peak = pinch.peak;
      if (peak && peak.span - pinch.span >= .065) {
        pinch.direction = 'close';
        pinch.start = peak.span;
        pinch.zoom = peak.zoom;
        report('双指靠近 · 缩回原始大小');
      } else {
        scene.zoomTo(Math.max(pinch.minimum, pinch.zoom + (pinch.span - pinch.start) * 1.34));
        const zoom = scene.currentZoom();
        if (measurement.wide && pinch.span >= PINCH_WIDE && zoom > 1 && (!peak || pinch.span > peak.span)) {
          pinch.peak = {span: pinch.span, zoom};
        }
        return;
      }
    }

    pinch.nearFrames = measurement.gap <= PINCH_NEAR ? pinch.nearFrames + 1 : 0;
    if (pinch.nearFrames >= 2) {
      scene.zoomTo(1);
      beginPinch('open', measurement.gap, 1, 1);
      report('已恢复原始大小');
      return;
    }
    const progress = Math.min(1, Math.max(0, (pinch.span - PINCH_NEAR) / (pinch.start - PINCH_NEAR)));
    scene.zoomTo(1 + (pinch.zoom - 1) * progress);
  }

  function applyPinch(measurement, name, expanded) {
    if (!measurement || !Number.isFinite(measurement.gap)) {
      resetPinch();
      return false;
    }
    const closeStart = pinch?.direction === 'close' ? pinch.start : pinch?.peak?.span;
    const nearEndOfClose = closeStart !== undefined && measurement.gap <= PINCH_NEAR;
    const stillClosing = closeStart !== undefined && measurement.gap < closeStart - .07;
    if ((name === 'Closed_Fist' && !measurement.touching && !nearEndOfClose)
        || (name === 'Pointing_Up' && measurement.thumbTucked && measurement.gap > .64 && !stillClosing)) {
      resetPinch();
      return false;
    }

    if (!pinch) {
      const currentZoom = scene.currentZoom();
      const start = measurement.touching ? 'open' : !expanded && measurement.wide && currentZoom > 1 ? 'close' : '';
      if (pinchCandidate !== start) { pinchCandidate = start; pinchFrames = 0; }
      if (!start) return false;
      resetPointing();
      if (++pinchFrames >= 2) {
        beginPinch(start, measurement.gap, currentZoom);
        report(expanded ? '张开双指 · 打开金框照片' : start === 'close' ? '双指靠近 · 缩回原始大小' : '双指张合 · 缩放树形');
      }
      return true;
    }

    pinch.span += (measurement.gap - pinch.span) * .48;
    if (!expanded) {
      resizeTree(measurement);
    } else if (!pinch.opened && pinch.span >= Math.max(.69, pinch.start + .23)) {
      pinch.opened = true;
      justOpenedPhoto = scene.openHighlightedPhoto();
      if (!justOpenedPhoto) resetPinch();
      report(justOpenedPhoto ? '双指靠近 · 返回照片' : '先左右移动手掌预选照片');
    }
    return true;
  }

  function applyPhotoClose(measurement) {
    if (!measurement || !Number.isFinite(measurement.gap)) {
      wideFrames = nearFrames = 0;
      if (++lostFrames >= 3) resetPhotoClose();
      return;
    }
    lostFrames = 0;
    if (!closeArmed) {
      wideFrames = measurement.wide ? wideFrames + 1 : 0;
      if (wideFrames >= 2) closeArmed = true;
      return;
    }
    nearFrames = measurement.touching ? nearFrames + 1 : 0;
    if (nearFrames >= 2) {
      closePhoto();
      resetPhotoClose();
      report('左右移动手掌 · 继续选照片');
    }
  }

  function selectWithPalm(landmarks) {
    palmPoint = followScreenPoint(palmPoint, palmCenter(landmarks));
    if (!palmPoint) { resetPalm(); return; }
    palmTravel += palmPoint.dx;
    const step = Math.abs(palmTravel) >= PHOTO_STEP ? Math.sign(palmTravel) : 0;
    palmTravel -= step * PHOTO_STEP;
    const focused = scene.focusPhoto(step);
    if (!focused) palmTravel = 0;
    report(focused ? `第 ${focused.position}/${focused.total} 张 · 双指张开查看` : '左右移动手掌 · 预选照片');
  }

  function apply(result, photoDetail = false) {
    const expanded = scene.isDispersed();
    if (previousMode !== null && previousMode !== expanded) reset();
    previousMode = expanded;
    const name = classifyGesture(result);
    const measurement = measurePinch(result, name);
    if (photoDetail !== viewingPhoto) {
      viewingPhoto = photoDetail;
      waitingForRelease = !photoDetail;
      resetPhotoClose(photoDetail && justOpenedPhoto);
      justOpenedPhoto = false;
      resetPinch();
      resetPointing();
      resetRotation();
      resetPalm();
    }
    if (photoDetail) { applyPhotoClose(measurement); return; }
    if (waitingForRelease) {
      if (measurement?.touching || (measurement?.gap < .60 && name !== 'Closed_Fist')) return;
      waitingForRelease = false;
    }
    if (!expanded && applyRotation(result, name, measurement)) return;
    if (applyPinch(measurement, name, expanded)) {
      if (expanded) resetPalm();
      return;
    }
    if (expanded && name !== 'Closed_Fist') {
      resetPointing();
      selectWithPalm(result.landmarks?.[0]);
      return;
    }
    if (expanded) resetPalm();
    if (name !== candidate) {
      resetPointing();
      candidate = name;
    }
    if (++repeats < 2 || !name || name === 'Pointing_Up') return;
    if (repeats !== 2) return;
    const shouldExpand = name === 'Open_Palm';
    scene.setDispersed(shouldExpand);
    previousMode = shouldExpand;
    resetRotation();
    report(shouldExpand ? '左右移动手掌 · 预选照片' : '食指旋转 · 双指缩放');
  }

  return {apply, reset};
}

export function setupHands(button, preview, scene, notify, {dialogMode, closePhoto}) {
  const label = button.querySelector('span');
  const video = preview.querySelector('video');
  const status = preview.querySelector('[role=status]');
  const actions = createHandActions(scene, message => {
    if (status.textContent !== message) status.textContent = message;
  }, closePhoto);
  let stream, recognizer, modelPromise, frame, token = 0, starting = false;
  let lastRead = 0, previousVideoTime = -1;

  function stop() {
    token++;
    starting = false;
    cancelAnimationFrame(frame);
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
    video.pause();
    video.srcObject = null;
    preview.hidden = true;
    button.setAttribute('aria-pressed', 'false');
    label.textContent = '开启手势';
    actions.reset();
    scene.clearPhotoFocus();
    lastRead = 0;
    previousVideoTime = -1;
  }

  function watch(now) {
    if (!stream) return;
    frame = requestAnimationFrame(watch);
    const mode = dialogMode();
    if (mode === 'blocked') { actions.reset(); return; }
    if (video.paused || now - lastRead < 68 || video.readyState < 2 || previousVideoTime === video.currentTime) return;
    lastRead = now;
    previousVideoTime = video.currentTime;
    try {
      actions.apply(recognizer.recognizeForVideo(video, now), mode === 'photo');
    } catch {
      stop();
      notify('摄像头手势已中断，可以继续触控。');
    }
  }

  async function loadModel() {
    const {FilesetResolver, GestureRecognizer} = await import('/assets/vision.mjs');
    const files = await FilesetResolver.forVisionTasks(WASM);
    return GestureRecognizer.createFromOptions(files, {baseOptions: {modelAssetPath: MODEL, delegate: 'CPU'}, runningMode: 'VIDEO', numHands: 1});
  }

  async function toggle() {
    if (stream || starting) { stop(); return; }
    if (!navigator.mediaDevices?.getUserMedia) {
      notify('当前浏览器未开放摄像头，可继续拖动和双指缩放。');
      return;
    }
    const request = ++token;
    starting = true;
    label.textContent = '正在开启';
    let timeout;
    try {
      const camera = await navigator.mediaDevices.getUserMedia({audio: false, video: {facingMode: 'user', width: {ideal: 320}, height: {ideal: 240}, frameRate: {ideal: 18, max: 24}}});
      if (token !== request) { camera.getTracks().forEach(track => track.stop()); return; }
      stream = camera;
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => { if (stream === camera) stop(); }, {once: true}));
      modelPromise ||= loadModel().catch(error => { modelPromise = undefined; throw error; });
      status.textContent = '正在加载手势识别';
      video.srcObject = camera;
      preview.hidden = false;
      [recognizer] = await Promise.race([
        Promise.all([modelPromise, video.play()]),
        new Promise((_, reject) => { timeout = setTimeout(() => reject(new Error('模型加载超时')), 45000); }),
      ]);
      if (token !== request) return;
      starting = false;
      button.setAttribute('aria-pressed', 'true');
      label.textContent = '关闭手势';
      status.textContent = scene.isDispersed() ? '左右移动手掌 · 预选照片' : '食指旋转 · 双指缩放';
      notify('张开五指散开，握拳聚拢。散开后左右移动手掌选照片。');
      frame = requestAnimationFrame(watch);
    } catch (error) {
      if (token !== request) return;
      stop();
      notify(error.name === 'NotAllowedError' ? '摄像头权限不可用。可点 Zoom 下的「散开」。' : '暂时无法开启手势。可点 Zoom 下的「散开」。');
    } finally { clearTimeout(timeout); }
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden && (stream || starting)) stop(); });
  window.addEventListener('pagehide', stop);
  return {toggle};
}
