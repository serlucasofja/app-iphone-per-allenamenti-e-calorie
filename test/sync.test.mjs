import test from 'node:test'; import assert from 'node:assert/strict';
import * as Y from '../sync.js'; import worker from '../worker/index.js';
const kv = () => { const m = new Map(); return { m, get: async k => m.get(k) ?? null, put: async (k, v) => void m.set(k, v), delete: async k => void m.delete(k) }; };
const call = (env, path, method = 'GET', key, body) => worker.fetch(new Request('https://x.y.workers.dev' + path, { method, body, headers: key ? { authorization: 'Bearer ' + key } : {} }), env);
const at = (d, h) => +new Date(2026, 11, d, h);
const S = { accent: 'rosso', profile: { born: 1990 }, weights: [{ d: '2026-12-30', kg: 77.7 }], log: { '2026-12-30': [{ n: 'Segreto', g: 200, k: 100, p: 10, c: 5, f: 1 }] }, workouts: [{ name: 'Vecchio', start: at(20, 9), end: at(20, 10), ex: [] }, { name: 'Full Body A', start: at(28, 18), end: at(28, 19), ex: [{ id: 'a', sets: [{ kg: 50, reps: 5 }] }] }] };
const next = { name: 'Full Body B', ex: [{ id: 'a', sets: [{ reps: 10, k: 'w' }, { reps: 8 }, { reps: 8 }] }, { id: 'b', sets: [{ reps: 30 }] }] };
const sum = () => Y.summary(S, { day: '2026-12-30', target: { k: 2500, p: 120, c: 300, f: 75, bmr: 1300 }, next, exOf: id => ({ n: id === 'a' ? 'Hip thrust' : 'Plank', t: id === 'a' ? 'kg' : 'sec' }) });
test('riepilogo: contenuto giusto e nessun dato in più', () => {
  const r = sum(); assert.deepEqual([r.k, r.p, r.c, r.f], [200, 20, 10, 2]); assert.deepEqual(r.t, { k: 2500, p: 120, c: 300, f: 75 });
  assert.deepEqual(r.week, ['2026-12-28']); assert.deepEqual(r.last, { name: 'Full Body A', day: '2026-12-28', min: 60, sets: 1 });
  assert.deepEqual(r.next.ex, [['Hip thrust', '2 × 8'], ['Plank', '1 × 30 s']]); assert.doesNotMatch(JSON.stringify(r), /Segreto|77\.7|1990|1300|Vecchio/);
});
test('indirizzo: solo workers.dev in https', () => {
  assert.equal(Y.cleanUrl(' ghisa-widget.sofi.workers.dev/ '), 'https://ghisa-widget.sofi.workers.dev');
  for (const u of ['', 'http://a.b.workers.dev', 'https://workers.dev', 'https://a.b.workers.dev.evil.com', 'https://evil.com/a.b.workers.dev', 'https://a.b.workers.dev:81']) assert.equal(Y.cleanUrl(u), null, u);
});
test('spazio online: scrive solo il proprietario, legge solo chi ha l’indirizzo', async () => {
  const env = { DATI: kv(), ORIGIN: 'https://o' }, k = Y.newKey(), other = Y.newKey(), id = await Y.readId(k), body = JSON.stringify(sum());
  assert.equal((await call(env, '/w', 'PUT', null, body)).status, 401); assert.equal((await call(env, '/w', 'PUT', k, '{}')).status, 400); assert.equal(env.DATI.m.size, 0);
  assert.equal((await call(env, '/w', 'PUT', k, body)).status, 200); assert.equal((await call(env, '/w', 'PUT', other, body)).status, 403); assert.equal((await call(env, '/w', 'DELETE', other)).status, 403);
  assert.equal((await call(env, '/w', 'PUT', k, JSON.stringify({ v: 1, day: '2026-12-30', x: 'a'.repeat(7000) }))).status, 413);
  const r = await call(env, '/r/' + id); assert.equal(r.status, 200); assert.equal((await r.json()).k, 200);
  assert.equal((await call(env, '/r/' + k)).status, 404); assert.equal((await call(env, '/')).status, 404); assert.equal((await call(env, '/w', 'OPTIONS')).status, 204);
  assert.equal((await call(env, '/w', 'DELETE', k)).status, 200); assert.equal((await call(env, '/r/' + id)).status, 404); assert.equal(env.DATI.m.size, 0);
});
