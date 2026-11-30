{
  const audio = document.querySelector('#bgm');
  const button = document.querySelector('#music');
  const label = button.querySelector('span');
  let enabled = true;
  let waitingForGesture = true;
  let failed = false;

  function updateButton() {
    const playing = !audio.paused;
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-label', playing ? '关闭背景音乐' : '播放背景音乐');
    label.textContent = failed ? '重试音乐' : !playing && enabled && waitingForGesture ? '音乐待播' : '音乐';
  }

  async function play(retry = false) {
    if (!enabled || !audio.paused) return;
    if (retry && audio.error) audio.load();
    failed = false;
    try {
      await audio.play();
      waitingForGesture = false;
    } catch (error) {
      if (!enabled || error.name === 'AbortError') return;
      waitingForGesture = error.name === 'NotAllowedError';
      failed = !waitingForGesture;
    }
    updateButton();
  }

  function playOnFirstInteraction(event) {
    if (event.isTrusted && waitingForGesture && !event.target.closest?.('#music') && event.key !== 'Escape') play();
  }

  button.addEventListener('click', () => {
    enabled = audio.paused;
    waitingForGesture = enabled;
    audio.autoplay = enabled;
    if (enabled) play(true);
    else audio.pause();
    updateButton();
  });
  audio.addEventListener('play', updateButton);
  audio.addEventListener('pause', updateButton);
  for (const event of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    document.addEventListener(event, playOnFirstInteraction, {capture: true, passive: true});
  }
  document.addEventListener('WeixinJSBridgeReady', () => play(), {once: true});
  window.addEventListener('pageshow', () => play());

  audio.volume = .42;
  audio.autoplay = true;
  updateButton();
  play();
}
