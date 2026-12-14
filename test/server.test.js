// Runs the full HTTP flow in mock mode (no API key needed).
process.env.MOCK = '1';
const test = require('node:test');
const assert = require('node:assert');
const { server } = require('../server');

test('end-to-end in mock mode', async (t) => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const page = await fetch(base + '/');
  assert.strictEqual(page.status, 200);
  const w = await (await fetch(base + '/api/mark/writing', { method: 'POST', body: JSON.stringify({ task: 'task2', prompt: 'p', response: 'Some essay text here.' }) })).json();
  assert.strictEqual(w.criteria.length, 4);
  assert.strictEqual(typeof w.overall, 'number');
  const tr = await (await fetch(base + '/api/transcribe', { method: 'POST', body: Buffer.from('fake') })).json();
  assert.ok(tr.text && tr.metrics);
  const s = await (await fetch(base + '/api/mark/speaking', { method: 'POST', body: JSON.stringify({ transcript: tr.text, metrics: tr.metrics, pronunciationOverride: null }) })).json();
  assert.ok(!s.criteria.find((c) => c.code === 'P').overridden);
  const s2 = await (await fetch(base + '/api/mark/speaking', { method: 'POST', body: JSON.stringify({ transcript: tr.text, pronunciationOverride: 8 }) })).json();
  assert.strictEqual(s2.criteria.find((c) => c.code === 'P').band, 8);
  const trav = await fetch(base + '/..%2f..%2fetc/passwd');
  assert.strictEqual(trav.status, 404);
});
