import { setupScene } from './scene.js?v=5';
import { setupHands } from './hand.js?v=8';
import { mountGestureGuide } from './gesture-guide.js?v=10';

const $ = selector => document.querySelector(selector);
const demo = [
  ['夜色里的灯串', '雪下了一整夜。回家路上的灯还亮着，每一盏都像在等谁。'],
  ['两杯热可可', '本来只想暖手，后来坐到窗上结霜也舍不得走。'],
  ['广场的圣诞树', '整座广场一起倒数。灯亮的时候，我也跟着陌生人鼓掌。'],
  ['山里的小屋', '推开门之前，我们站在雪里听了好一会儿木柴燃烧的声音。'],
  ['窗边的礼物', '我把去年留下的红丝带系了回去。有些祝福可以用很多年。'],
  ['雪中的末班电车', '赶上末班车的那一刻，恰好听见司机说，圣诞快乐。'],
].map(([title, caption], index) => ({id: `example-${index + 1}`, title, caption, photo: `/assets/memory-${index + 1}.jpg`, demo: true}));

const modal = $('#modal');
const content = $('#dialog-content');
const count = $('#count');
const toast = $('#toast');
let remote = [], cursor = null, connectionError = false, initialLoading = true;
let currentDialog = '', dialogSource, cleanup = () => {}, toastTimer, loadRevision = 0;
const scene = setupScene(openMemory);

const icon = name => `<svg aria-hidden="true"><use href="#i-${name}"/></svg>`;
const memories = () => [...remote, ...demo];

function notify(message) {
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3800);
}

function showDialog(kind, html, source) {
  cleanup();
  cleanup = () => {};
  if (!modal.open) dialogSource = source || document.activeElement;
  currentDialog = kind;
  content.innerHTML = html;
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  content.querySelector('h2')?.focus({preventScroll: true});
}

function closeDialog() {
  if (modal.open) modal.close();
}

$('#close').addEventListener('click', closeDialog);
modal.addEventListener('close', () => {
  cleanup();
  cleanup = () => {};
  currentDialog = '';
  scene.selected();
  if (dialogSource?.isConnected) dialogSource.focus({preventScroll: true});
});
modal.addEventListener('click', event => { if (event.target === modal) closeDialog(); });

async function getMemories(before = '') {
  const query = before ? `?before=${encodeURIComponent(before)}` : '';
  const response = await fetch(`/api/memories${query}`, {cache: 'no-store'});
  if (!response.ok) throw new Error('加载请求失败');
  return response.json();
}

function updateCount(total) {
  count.textContent = new Intl.NumberFormat('en-US').format(total);
}

function updateTree() {
  const visible = [...remote.slice(0, 8), ...demo];
  scene.updateCards(visible);
}

async function refresh() {
  const revision = ++loadRevision;
  try {
    const page = await getMemories();
    if (revision !== loadRevision) return;
    remote = page.memories;
    cursor = page.next;
    connectionError = false;
    updateCount(page.total);
    updateTree();
  } catch {
    if (revision !== loadRevision) return;
    connectionError = true;
  } finally {
    if (revision === loadRevision) {
      initialLoading = false;
      if (currentDialog === 'gallery') renderGallery();
    }
  }
}

function openMemory(memory, source, fromGallery = false) {
  const stripPhoto = scene.isDispersed() && Boolean(source?.closest('#memory-strip'));
  const handHint = stripPhoto && $('#hand').getAttribute('aria-pressed') === 'true';
  scene.selected(memory.id);
  showDialog(stripPhoto ? 'strip-photo' : 'memory', `<h2 id="modal-title" tabindex="-1"></h2>
    <img class="photo-detail" alt="">
    <p class="caption"></p><div class="details-meta"></div>
    ${handHint ? '<p class="subtle">拇指和食指由远到近，可返回继续选照片。</p>' : ''}
    ${fromGallery ? '<button class="text-button" id="back-gallery" type="button">返回全部记忆</button>' : ''}`, source);
  $('#modal-title').textContent = memory.title || '一份圣诞记忆';
  const photo = $('.photo-detail');
  photo.alt = memory.title || '上传者分享的圣诞照片';
  photo.src = memory.photo;
  $('.caption').textContent = memory.caption;
  const meta = $('.details-meta');
  if (memory.demo) {
    meta.textContent = '示例记忆 · AI 生成照片';
  } else {
    const author = document.createElement('span');
    author.textContent = memory.nickname || '匿名';
    meta.append(author);
    if (memory.city) {
      const place = document.createElement('span');
      place.innerHTML = icon('location');
      place.append(` ${memory.city}`);
      meta.append(place);
    }
    const date = document.createElement('time');
    const timestamp = new Date(memory.createdAt);
    date.dateTime = timestamp.toISOString();
    date.textContent = new Intl.DateTimeFormat('zh-CN', {dateStyle: 'long'}).format(timestamp);
    meta.append(date);
  }
  $('#back-gallery')?.addEventListener('click', openGallery);
}

function showAnOrnament() {
  const strip = $('#memory-strip');
  const left = strip.getBoundingClientRect().left;
  const photo = strip.hidden ? $('.ornament[style*="visibility: visible"]')
    : [...strip.querySelectorAll('.ornament')].find(button => button.getBoundingClientRect().right > left + 22);
  if (photo) photo.click();
  else openGallery();
}

function openGallery() {
  scene.selected();
  showDialog('gallery', `<h2 id="modal-title" tabindex="-1">树上的记忆</h2>
    <p class="subtle" id="gallery-status" role="status"></p><div class="gallery"></div>
    <button class="text-button" id="more-memories" type="button" hidden>加载更多记忆</button>`);
  renderGallery();
  $('#more-memories').addEventListener('click', async event => {
    if (connectionError) { await refresh(); return; }
    const button = event.currentTarget;
    if (!cursor) return;
    button.disabled = true;
    const usedCursor = cursor;
    try {
      const page = await getMemories(usedCursor);
      if (cursor !== usedCursor) return;
      const existing = new Set(remote.map(memory => memory.id));
      remote.push(...page.memories.filter(memory => !existing.has(memory.id)));
      cursor = page.next;
      if (currentDialog === 'gallery') renderGallery();
    } catch {
      if (currentDialog === 'gallery') $('#gallery-status').textContent = '这一页暂时没有加载成功，请重试。';
    } finally { button.disabled = false; }
  });
}

function renderGallery() {
  const grid = $('.gallery');
  const list = memories();
  const status = $('#gallery-status');
  status.textContent = initialLoading ? '正在读取公开记忆…' : connectionError ? '暂时无法读取最新记忆。' : remote.length ? '' : '示例记忆已点亮，等你挂上第一张照片。';
  status.hidden = !status.textContent;
  const more = $('#more-memories');
  more.hidden = !cursor && !connectionError;
  more.textContent = connectionError ? '重新加载' : '加载更多记忆';
  grid.replaceChildren(...list.map(memory => {
    const button = document.createElement('button');
    button.type = 'button';
    const image = new Image();
    image.alt = '';
    image.src = memory.photo;
    image.loading = 'lazy';
    const label = document.createElement('span');
    label.textContent = memory.demo ? `示例 · ${memory.title}` : `${memory.nickname || '匿名'}${memory.city ? ` · ${memory.city}` : ''}`;
    button.setAttribute('aria-label', `打开记忆：${memory.caption.slice(0, 36)}`);
    button.append(image, label);
    button.addEventListener('click', () => openMemory(memory, button, true));
    return button;
  }));
}

function uniqueId() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}

async function preparePhoto(file) {
  if (file.size > 24 * 1024 * 1024) throw new Error('照片需小于 24 MB。');
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new Error('无法读取这张照片，请选择 JPG、PNG 或 WebP。'));
      image.src = url;
    });
    const scale = Math.min(1, 1440 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', {alpha: false});
    ctx.fillStyle = '#141117';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .83));
    if (!jpeg || jpeg.size > 1_500_000) throw new Error('这张照片过大，请试试尺寸更小的版本。');
    return jpeg;
  } finally { URL.revokeObjectURL(url); }
}

function openUpload() {
  showDialog('upload', `<h2 id="modal-title" tabindex="-1">挂上一份记忆</h2>
    <p class="subtle">这张照片和配文会公开展示在同一棵树上。</p>
    <form id="memory-form">
      <input id="photo-input" type="file" accept="image/*" hidden>
      <button id="pick-photo" type="button" class="pick-photo">${icon('image')}<span>选择一张照片</span></button>
      <label class="field">写一句配文<textarea name="caption" required maxlength="140" placeholder="今天，有什么想留在树上？"></textarea></label>
      <div class="fields-row">
        <label class="field"><span>昵称 <em>选填</em></span><input name="nickname" maxlength="28" placeholder="匿名" autocomplete="off"></label>
        <label class="field"><span>城市 <em>选填</em></span><input name="city" maxlength="36" placeholder="例：上海" autocomplete="off"></label>
      </div>
      <p class="form-error" id="form-message" role="status" hidden></p>
      <button class="gold-button modal-action" type="submit">点亮我的记忆</button>
    </form>`);
  const form = $('#memory-form');
  const message = $('#form-message');
  const input = $('#photo-input');
  const pick = $('#pick-photo');
  const submit = form.querySelector('[type=submit]');
  let jpeg, preview, id, oldPayload = '', choice = 0, pending = false;
  function report(text = '') { message.textContent = text; message.hidden = !text; }
  cleanup = () => { if (preview) URL.revokeObjectURL(preview); };
  pick.addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const file = input.files[0];
    if (!file) return;
    const token = ++choice;
    input.value = '';
    pending = true;
    submit.disabled = true;
    report('正在准备照片…');
    try {
      const processed = await preparePhoto(file);
      if (token !== choice || !modal.open || currentDialog !== 'upload' || !form.isConnected) return;
      jpeg = processed;
      id = null;
      if (preview) URL.revokeObjectURL(preview);
      preview = URL.createObjectURL(jpeg);
      const thumb = new Image();
      thumb.alt = '';
      thumb.src = preview;
      pick.replaceChildren(thumb, Object.assign(document.createElement('span'), {textContent: '更换照片'}));
      report();
    } catch (error) {
      if (token === choice) report(error.message);
    } finally {
      if (token === choice) { pending = false; submit.disabled = false; }
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (pending || submit.disabled) return;
    if (!jpeg) { report('请先选择一张照片。'); pick.focus(); return; }
    const fields = new FormData(form);
    const payload = JSON.stringify(Object.fromEntries(['caption', 'nickname', 'city'].map(key => [key, fields.get(key).trim()])));
    if (!fields.get('caption').trim()) { report('请写一句配文。'); form.elements.caption.focus(); return; }
    if (!id || oldPayload !== payload) id = uniqueId();
    oldPayload = payload;
    report();
    pick.disabled = submit.disabled = true;
    submit.textContent = '正在点亮…';
    try {
      const response = await fetch('/api/memories', {method: 'POST', headers: {
        'Content-Type': 'image/jpeg', 'X-Memory-Id': id, 'X-Memory-Fields': encodeURIComponent(payload),
      }, body: jpeg});
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || '上传暂时失败，请重试。');
      remote = [result.memory, ...remote.filter(memory => memory.id !== result.memory.id)];
      updateCount(result.total);
      updateTree();
      if (modal.open && currentDialog === 'upload' && form.isConnected) openMemory(result.memory, $('#add'));
      else notify('你的记忆已点亮。');
      refresh();
    } catch (error) {
      report(error instanceof TypeError ? '连接中断，请重试。' : error.message);
    } finally {
      pick.disabled = submit.disabled = false;
      submit.textContent = '点亮我的记忆';
    }
  });
}

function showHelp() {
  showDialog('help', `<h2 id="modal-title" tabindex="-1">怎样探索这棵树</h2>
    <ul class="help-list"><li>单指拖动可旋转，双指捏合或拉开可缩放。电脑上也可用鼠标滚轮。</li>
    <li>点亮框里的照片，打开一份记忆。</li><li>点 Add My Memory，把一张照片和一句话挂到树上。</li>
    <li>树形下，伸直食指并左右移动可锁定旋转。树已放大时，食指横移优先控制旋转。收回食指或把手移出画面后，可再用拇指和食指张合缩放。</li>
    <li>散成银河后，左右移动手掌，让照片依次亮起金框。拇指和食指由近到远可打开金框照片，由远到近可关闭详情并继续选照片。握拳可聚回树形。</li>
    <li>也可以在 Zoom 中点「散开」或「聚拢」。</li></ul>
    <button class="text-button guide-link" id="view-gesture-guide" type="button">${icon('hand')}观看手势教程</button>
    <p class="subtle">Memories 只统计访客公开上传的记忆。</p>
    <p class="subtle">音乐为门德尔松《乘着歌声的翅膀》，由 Park Sisters 演奏。本站剪去片头空白和曲尾掌声，并做了淡出。<br><a href="https://commons.wikimedia.org/wiki/File:4_-_On_Wings_of_Song_(Mendelssohn)_-_Park_Sisters.ogg" target="_blank" rel="noopener">录音来源</a> · <a href="https://creativecommons.org/licenses/by-sa/4.0/" target="_blank" rel="noopener">CC BY-SA 4.0</a> · <a href="https://music.163.com/song?id=25830166" target="_blank" rel="noopener">网易云版本</a></p>`);
  $('#view-gesture-guide').addEventListener('click', () => showGestureGuide(false));
}

const gestureGuideKey = 'memora-gesture-guide-seen';
let gestureGuideSeen = false;
try { gestureGuideSeen = localStorage.getItem(gestureGuideKey) === '1'; } catch {}

function showGestureGuide(onboarding) {
  showDialog('gesture-guide', `<section class="gesture-guide">
    <h2 id="modal-title" tabindex="-1">跟着做手势</h2>
    <div class="guide-stage">
      <div class="guide-stage-labels" aria-hidden="true"><span>手势示范</span><span>树上的变化</span></div>
      <canvas width="720" height="368" aria-hidden="true"></canvas>
      <button type="button" class="guide-playback"></button>
    </div>
    <div class="guide-step" aria-live="polite" aria-atomic="true">
      <span class="guide-progress"></span><h3></h3><p></p>
    </div>
    <div class="guide-actions">
      <button type="button" class="text-button guide-previous">上一步</button>
      <button type="button" class="gold-button modal-action guide-next">下一步</button>
    </div>
    ${onboarding ? '<button type="button" class="text-button guide-skip">跳过教程，开启手势</button>' : ''}
  </section>`);
  cleanup = mountGestureGuide($('.gesture-guide'), {
    finishLabel: onboarding ? '开启摄像头' : '完成',
    finish() {
      closeDialog();
      if (!onboarding) return;
      gestureGuideSeen = true;
      try { localStorage.setItem(gestureGuideKey, '1'); } catch {}
      handControls.toggle();
    },
  });
}

async function copyLink(input) {
  try {
    await navigator.clipboard.writeText(input.value);
    return true;
  } catch {
    input.focus();
    input.select();
    input.setSelectionRange(0, input.value.length);
    try { return document.execCommand('copy'); } catch { return false; }
  }
}

async function shareTree() {
  const url = `${location.origin}/`;
  const wechat = /MicroMessenger/i.test(navigator.userAgent);
  if (!wechat && navigator.share) {
    try {
      await navigator.share({title: 'MEMORA · 圣诞记忆树', text: '每一份记忆，都让圣诞更亮一点。', url});
      return;
    } catch (error) { if (error.name === 'AbortError') return; }
  }
  showDialog('share', `<h2 id="modal-title" tabindex="-1">分享这棵树</h2>
    <p class="subtle">${wechat ? '点击微信右上角「⋯」，即可发送给朋友、群聊或分享到朋友圈。也可以复制链接。' : '复制链接后，可以粘贴到微信群聊或发送给好友。'}</p>
    <input class="share-url" aria-label="圣诞树链接" readonly><button id="copy-link" type="button" class="gold-button modal-action">复制链接</button>
    <p class="subtle" id="copy-status" role="status" style="margin-top:10px" hidden></p>`);
  const input = $('.share-url');
  input.value = url;
  input.addEventListener('click', () => input.select());
  $('#copy-link').addEventListener('click', async () => {
    const status = $('#copy-status');
    status.textContent = await copyLink(input) ? '链接已复制。' : '请长按选中的网址并复制。';
    status.hidden = false;
  });
}

$('#help').addEventListener('click', showHelp);
$('#share').addEventListener('click', shareTree);
$('#add').addEventListener('click', openUpload);
$('#explore').addEventListener('click', openGallery);
$('#rotate').addEventListener('click', scene.rotate);
$('#tap').addEventListener('click', showAnOrnament);
$('#zoom').addEventListener('click', () => {
  const panel = $('#zoom-panel');
  panel.hidden = !panel.hidden;
  $('#zoom').setAttribute('aria-expanded', `${!panel.hidden}`);
});
$('#zoom-in').addEventListener('click', () => scene.zoomBy(.15));
$('#zoom-out').addEventListener('click', () => scene.zoomBy(-.15));
$('#zoom-reset').addEventListener('click', () => scene.zoomTo(1));
const handButton = $('#hand');
const handControls = setupHands(handButton, $('#hand-preview'), scene, notify, {
  dialogMode() {
    if (!modal.open) return '';
    return currentDialog === 'strip-photo' ? 'photo' : 'blocked';
  },
  closePhoto: closeDialog,
});
handButton.addEventListener('click', () => {
  if (gestureGuideSeen || handButton.getAttribute('aria-pressed') === 'true') handControls.toggle();
  else showGestureGuide(true);
});

updateTree();
refresh();
document.addEventListener('visibilitychange', () => { if (!document.hidden && !modal.open) refresh(); });
setInterval(() => { if (!document.hidden && !modal.open) refresh(); }, 90000);
