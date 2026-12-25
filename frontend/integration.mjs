import assert from 'node:assert/strict';
import fs from 'node:fs';
import { HocuspocusProvider } from '@hocuspocus/provider';
import * as Y from 'yjs';
import { setTimeout as sleep } from 'node:timers/promises';

async function api(path, token, body, method = body ? 'POST' : 'GET', expected) {
  const response = await fetch('http://127.0.0.1:15436/api/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  assert(expected ? response.status === expected : response.ok, path + ' ' + response.status);
  if (response.ok && response.status !== 204) return response.json();
}
const state = process.env.PGDATA + '/session.json';
if (process.argv[2]) {
  const { path, token, count } = JSON.parse(fs.readFileSync(state));
  console.time('cold REST');
  assert.equal((await api(path, token)).objects.length, count);
  console.timeEnd('cold REST');
  process.exit();
}
const session = () => api('eval/session', null, {});
const {
  board_id: name,
  owner_token: o,
  editor_token: e,
  commenter_token: c,
  viewer_token: v,
} = await session();
const b = 'boards/' + name + '/';
const objects = b + 'objects';
await api(objects, (await session()).owner_token, undefined, 'GET', 403);
await api(objects, c, {}, 'POST', 403);
const { id } = await api(objects, e, { type: 'sticky', text: 'hello' });
const comments = b + 'comments';
const data = { object_id: id, body: 'hello @editor' };
await api(comments, v, data, 'POST', 403);
await api(comments, c, { ...data, body: '@unknown' }, 'POST', 404);
const root = await api(comments, c, data);
await api(comments, e, { ...data, parent_id: root.id, body: 'reply' });
assert.equal((await api(comments, v)).length, 2);
const toggle = comments + '/' + root.id + '/resolve';
await api(toggle, c, {}, 'PATCH', 403);
for (const resolved of [true, false])
  assert.equal((await api(toggle, o, {}, 'PATCH')).resolved, resolved);
const inbox = b + 'notifications';
const { items, unread } = await api(inbox, e);
assert.equal(unread, 1);
await api(inbox + '/' + items[0].id + '/read', e, {}, 'PATCH');
assert.equal((await api(inbox, e)).unread, 0);
assert.equal((await api(inbox, c)).unread, 1);
console.log('comments, permissions and inbox passed');
const user = { handle: 'tester', password: crypto.randomUUID() };
await api('auth/register', null, user);
const { token } = await api('auth/login', null, user);
const workspace = await api('workspaces', token, { name: 'team' });
const board = await api('workspaces/' + workspace.id + '/boards', token, { name: 'demo' });
const invite = await api('boards/' + board.board + '/invite', board.token, { role: 'viewer' });
const guest = await api('auth/register', null, { ...user, handle: 'guest' });
const joined = await api('join/' + invite.code, guest.token, {});
await api('boards/' + board.board + '/objects', joined.token, {}, 'POST', 403);
console.log('accounts and invite passed');
const job = await api(b + 'ai', o, { kind: 'summary' });
const version = await api(b + 'versions', o, { label: 'test' });
await api(objects + '/' + id, e, { text: 'new' }, 'PATCH');
await api(b + 'versions/' + version.id + '/restore', o, {});
assert.equal((await api(objects, e)).objects[0].text, 'hello');
await Promise.all(
  Array.from({ length: 100 }, (_, i) => api(objects + '/' + id, i % 2 ? o : e, { x: i }, 'PATCH')),
);
assert.equal((await api(objects, e)).objects.length, 1);
console.log('100 concurrent PATCH requests passed');
const extra = await session();
const endpoint = 'boards/' + extra.board_id + '/objects';
const created = await Promise.all(
  Array.from({ length: 48 }, (_, i) =>
    api(endpoint, i % 2 ? extra.editor_token : extra.owner_token, {
      type: ['sticky', 'rect', 'ellipse', 'frame', 'text', 'connector'][i % 6],
    }),
  ),
);
assert.equal((await api(endpoint, extra.owner_token)).objects.length, 48);
const connector = await api(
  endpoint + '/' + created[5].id,
  extra.editor_token,
  { sourceId: created[0].id, targetId: created[1].id },
  'PATCH',
);
assert.equal(connector.targetId, created[1].id);
console.log('48 concurrent creates and connector patch passed');
const clients = await Promise.all(
  [v, c, o, e, e, e, e, e, e, e].map(
    (token) =>
      new Promise((resolve, reject) => {
        const document = new Y.Doc();
        const provider = new HocuspocusProvider({
          url: 'ws://127.0.0.1:15434',
          name,
          token,
          document,
          onSynced: () => resolve(provider),
          onAuthenticationFailed: () => reject(Error('auth failed')),
        });
        setTimeout(() => reject(Error('sync timeout')), 8000).unref();
      }),
  ),
);
const map = (i) => clients[i].document.getMap('objects');
for (let i = 0; i < 10; i++)
  map(i)
    .get(id)
    .set('client' + i, true);
await api(objects + '/' + id, o, { x: 66 }, 'PATCH');
await sleep(1200);
assert.equal((await api(b + 'ai/' + job.id, o)).status, 'failed');
assert.equal(map(0).get(id).get('x'), 66);
const note = (await api(objects, o)).objects[0];
for (let i = 0; i < 10; i++) assert.equal(note['client' + i], i < 2 ? undefined : true);
console.log('history, worker failure, 10 providers, REST sync and read-only passed');
clients[2].disconnect();
await sleep(250);
map(2).get(id).set('x', 42);
map(3).get(id).set('y', 75);
await clients[2].connect();
await sleep(1200);
assert.equal(map(3).get(id).get('x'), 42);
assert.equal(map(2).get(id).get('y'), 75);
console.log('offline merge passed');
clients[3].document.transact(() => {
  for (let i = 1; i < 2000; i++) {
    const obj = new Y.Map();
    for (const [k, val] of Object.entries({
      id: String(i),
      type: 'sticky',
      text: new Y.Text('example'),
      x: i,
      y: i,
      w: 180,
      h: 130,
      color: '#ffff00',
    }))
      obj.set(k, val);
    map(3).set(String(i), obj);
  }
});
await sleep(2200);
assert.equal((await api(objects, o)).objects.length, 2000);
clients.forEach((p) => p.destroy());
await sleep(2200);
fs.writeFileSync(state, JSON.stringify({ path: objects, token: o, count: 2000 }));
process.exit();
