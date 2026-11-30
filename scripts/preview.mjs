import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {Readable} from 'node:stream';
import {DatabaseSync} from 'node:sqlite';
import {createHash} from 'node:crypto';
import worker from '../dist/server/index.js';

const database = new DatabaseSync(':memory:');
database.exec(await readFile(new URL('../drizzle/0000_memories.sql', import.meta.url), 'utf8'));
const files = new Map();
const env = {
  DB: {
    prepare(sql) {
      const statement = database.prepare(sql);
      function bound(args = []) {
        return {bind: (...values) => bound(values), first: () => statement.get(...args), all: () => ({results: statement.all(...args)}), run: () => statement.run(...args)};
      }
      return bound();
    },
  },
  BUCKET: {
    put(key, bytes) { files.set(key, bytes); },
    get(key) {
      const bytes = files.get(key);
      return bytes ? {body: bytes, size: bytes.length, httpEtag: `"${createHash('sha256').update(bytes).digest('hex')}"`} : null;
    },
  },
};

const port = Number(process.env.MEMORA_PREVIEW_PORT || 3990);
createServer(async (event, output) => {
  try {
    const headers = new Headers(event.headers);
    const body = ['GET','HEAD'].includes(event.method) ? undefined : Readable.toWeb(event);
    const request = new Request(`http://${event.headers.host}${event.url}`, {method: event.method, headers, body, duplex: body ? 'half' : undefined});
    const response = await worker.fetch(request, env);
    output.writeHead(response.status, Object.fromEntries(response.headers));
    if (response.body) Readable.fromWeb(response.body).pipe(output);
    else output.end();
  } catch (error) {
    console.error(error);
    output.writeHead(500).end();
  }
}).listen(port, '127.0.0.1', () => console.log(`MEMORA local preview http://127.0.0.1:${port}/`));
