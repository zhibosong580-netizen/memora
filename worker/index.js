const MAX_BYTES = 1_500_000;
const PAGE = 24;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const MEDIA_VERSION = '0.10.22-rc.20250304';
const WASM_FILES = new Set([
  'vision_wasm_internal.js', 'vision_wasm_internal.wasm',
  'vision_wasm_nosimd_internal.js', 'vision_wasm_nosimd_internal.wasm',
]);
const utf8 = new TextEncoder();

const headers = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'",
};

function json(value, status = 200) {
  return Response.json(value, {status, headers: {...headers, 'Cache-Control': 'no-store'}});
}

function publicMemory(row) {
  return {id: row.id, caption: row.caption, nickname: row.nickname, city: row.city, createdAt: row.created_at, photo: `/memory/${row.id}.jpg`};
}

async function total(db) {
  return (await db.prepare('SELECT COUNT(*) AS n FROM memories WHERE published = 1').first()).n;
}

async function list(db, url) {
  const cursor = url.searchParams.get('before');
  let sql = 'SELECT id, caption, nickname, city, created_at FROM memories WHERE published = 1';
  let args = [];
  if (cursor) {
    const match = /^(\d{13}):(.+)$/.exec(cursor);
    if (!match || !UUID.test(match[2])) return json({error: '记忆页码无效。'}, 400);
    sql += ' AND (created_at, id) < (?, ?)';
    args = [Number(match[1]), match[2]];
  }
  const [{results}, count] = await Promise.all([
    db.prepare(`${sql} ORDER BY created_at DESC, id DESC LIMIT ?`).bind(...args, PAGE + 1).all(), total(db),
  ]);
  const last = results[PAGE - 1];
  return json({memories: results.slice(0, PAGE).map(publicMemory), total: count, next: results.length > PAGE ? `${last.created_at}:${last.id}` : null});
}

function validJpeg(bytes) {
  if (bytes.length < 40 || bytes[0] !== 255 || bytes[1] !== 216 || bytes.at(-2) !== 255 || bytes.at(-1) !== 217) return false;
  let offset = 2;
  let dimensions = false;
  while (offset + 8 < bytes.length && bytes[offset] === 255) {
    const mark = bytes[offset + 1];
    if (mark === 218) return dimensions;
    const length = bytes[offset + 2] * 256 + bytes[offset + 3];
    if (length < 2 || offset + 2 + length > bytes.length) return false;
    if (mark === 192 || mark === 194) {
      const height = bytes[offset + 5] * 256 + bytes[offset + 6];
      const width = bytes[offset + 7] * 256 + bytes[offset + 8];
      dimensions = length >= 8 && width > 0 && height > 0 && width <= 1440 && height <= 1440;
    }
    offset += 2 + length;
  }
  return false;
}

async function bodyBytes(request) {
  if (!request.body || Number(request.headers.get('Content-Length')) > MAX_BYTES) return null;
  const reader = request.body.getReader();
  const chunks = [];
  let length = 0;
  while (true) {
    const {value, done} = await reader.read();
    if (done) break;
    length += value.byteLength;
    if (length > MAX_BYTES) { await reader.cancel(); return null; }
    chunks.push(value);
  }
  const bytes = new Uint8Array(length);
  let position = 0;
  for (const chunk of chunks) { bytes.set(chunk, position); position += chunk.length; }
  return bytes;
}

async function hash(bytes) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), n => n.toString(16).padStart(2, '0')).join('');
}

async function publish(request, env, url) {
  const origin = request.headers.get('Origin');
  if (origin && origin !== url.origin) return json({error: '请从 MEMORA 页面上传。'}, 403);
  const id = request.headers.get('X-Memory-Id') || '';
  const fields = request.headers.get('X-Memory-Fields') || '';
  if (!UUID.test(id) || fields.length > 4096) return json({error: '上传信息无效。'}, 400);
  if (request.headers.get('Content-Type') !== 'image/jpeg') return json({error: '请从页面重新选择一张照片。'}, 415);
  let caption, nickname, city;
  try {
    const form = JSON.parse(decodeURIComponent(fields));
    caption = form.caption.trim();
    nickname = form.nickname.trim();
    city = form.city.trim();
    if (!caption || caption.length > 140 || nickname.length > 28 || city.length > 36) throw new Error();
  } catch { return json({error: '请填写一句配文，并检查昵称和城市的长度。'}, 400); }
  const bytes = await bodyBytes(request);
  if (!bytes) return json({error: '照片太大，请选择尺寸更小的照片。'}, 413);
  if (!validJpeg(bytes)) return json({error: '照片格式不正确，请重新选择。'}, 415);
  const now = Date.now();
  const fingerprint = await hash(utf8.encode(JSON.stringify([caption, nickname, city, await hash(bytes)])));
  const ip = request.headers.get('CF-Connecting-IP') || 'unavailable';
  const rateKey = await hash(utf8.encode(`memora/v1/${url.hostname}/${ip}`));
  const db = env.DB;
  await db.prepare(`INSERT INTO memories (id, caption, nickname, city, created_at, fingerprint, rate_key)
    SELECT ?, ?, ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM memories WHERE rate_key = ? AND created_at > ?) < 8
    ON CONFLICT(id) DO NOTHING`).bind(id, caption, nickname, city, now, fingerprint, rateKey, rateKey, now - 600_000).run();
  const row = await db.prepare('SELECT * FROM memories WHERE id = ?').bind(id).first();
  if (!row) return json({error: '刚刚上传了多份记忆，请过几分钟再试。'}, 429);
  if (row.fingerprint !== fingerprint) return json({error: '上传内容已变化，请重新选择照片。'}, 409);
  if (!row.published) {
    await env.BUCKET.put(`${id}.jpg`, bytes, {httpMetadata: {contentType: 'image/jpeg'}});
    await db.prepare('UPDATE memories SET published = 1 WHERE id = ?').bind(id).run();
  }
  return json({memory: publicMemory(row), total: await total(db)}, row.published ? 200 : 201);
}

async function photo(request, env, id) {
  if (!UUID.test(id)) return new Response(null, {status: 404});
  const row = await env.DB.prepare('SELECT id FROM memories WHERE id = ? AND published = 1').bind(id).first();
  if (!row) return new Response(null, {status: 404});
  const object = await env.BUCKET.get(`${id}.jpg`);
  if (!object) return new Response(null, {status: 404});
  const etag = object.httpEtag;
  const metadata = {...headers, 'Content-Type': 'image/jpeg', 'Cache-Control': 'public, max-age=86400', 'ETag': etag};
  if (request.headers.get('If-None-Match') === etag) return new Response(null, {status: 304, headers: metadata});
  return new Response(request.method === 'HEAD' ? null : object.body, {headers: {...metadata, 'Content-Length': object.size}});
}

function embedded(request, url) {
  const entry = ASSETS[url.pathname];
  if (!Array.isArray(entry)) return null;
  const [type, encoded, etag] = entry;
  const metadata = {...headers, 'Content-Type': type, 'ETag': etag, 'Cache-Control': url.pathname === '/' ? 'no-cache' : 'public, max-age=3600'};
  if (request.headers.get('If-None-Match') === etag) return new Response(null, {status: 304, headers: metadata});
  let bytes;
  if (Uint8Array.fromBase64) bytes = Uint8Array.fromBase64(encoded);
  else {
    const decoded = atob(encoded);
    bytes = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) bytes[i] = decoded.charCodeAt(i);
  }
  if (url.pathname === '/') {
    const origin = url.origin.replace(/[<>"'&]/g, '');
    bytes = utf8.encode(new TextDecoder().decode(bytes).replaceAll('__ORIGIN__', origin));
  }
  let status = 200;
  if (type.startsWith('audio/')) {
    metadata['Accept-Ranges'] = 'bytes';
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('Range') || '');
    if (range && (range[1] || range[2])) {
      const start = range[1] ? Number(range[1]) : Math.max(0, bytes.length - Number(range[2]));
      const end = range[1] && range[2] ? Math.min(bytes.length - 1, Number(range[2])) : bytes.length - 1;
      if (start > end) return new Response(null, {status: 416, headers: {...metadata, 'Content-Range': `bytes */${bytes.length}`}});
      metadata['Content-Range'] = `bytes ${start}-${end}/${bytes.length}`;
      bytes = bytes.subarray(start, end + 1);
      status = 206;
    }
  }
  metadata['Content-Length'] = bytes.length;
  return new Response(request.method === 'HEAD' ? null : bytes, {status, headers: metadata});
}

async function visionAsset(path, method) {
  const prefix = '/assets/vision-wasm/';
  const name = path.slice(prefix.length);
  let source, type;
  if (path === '/assets/gesture-recognizer.task') {
    source = 'https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task';
    type = 'application/octet-stream';
  } else if (path.startsWith(prefix) && WASM_FILES.has(name)) {
    source = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MEDIA_VERSION}/wasm/${name}`;
    type = name.endsWith('.wasm') ? 'application/wasm' : 'application/javascript; charset=utf-8';
  } else return null;
  const response = await fetch(source, {method, cf: {cacheEverything: true, cacheTtl: 86400}});
  if (!response.ok) return new Response(null, {status: 502});
  return new Response(response.body, {headers: {...headers, 'Content-Type': type, 'Cache-Control': 'public, max-age=86400'}});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const {pathname} = url;
    try {
      if (pathname === '/api/memories') {
        if (request.method === 'GET') return await list(env.DB, url);
        if (request.method === 'POST') return await publish(request, env, url);
        return json({error: '请求方式无效。'}, 405);
      }
      if (!['GET','HEAD'].includes(request.method)) return new Response(null, {status: 405});
      if (pathname.startsWith('/memory/') && pathname.endsWith('.jpg')) return await photo(request, env, pathname.slice(8, -4));
      return embedded(request, url) || await visionAsset(pathname, request.method) || new Response('页面不存在', {status: 404, headers});
    } catch (error) {
      console.error('MEMORA request error', pathname, error.message);
      return json({error: '服务暂时不可用，请稍后重试。'}, 503);
    }
  },
};
