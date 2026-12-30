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

test('real provider without speech-to-text refuses instead of using the sample transcript', async () => {
  const { execFileSync } = require('child_process');
  const out = execFileSync(process.execPath, ['-e', `
    process.env.LLM_BASE_URL='http://127.0.0.1:1/v1';
    const ai=require('./src/openai');
    ai.transcribe({buffer:Buffer.from('x')}).then(()=>console.log('MOCKED'),e=>console.log('ERR',e.status));
  `], { cwd: require('path').join(__dirname, '..'), env: { PATH: process.env.PATH } }).toString();
  require('assert').match(out, /ERR 503/);
});
