// Runs the full HTTP flow in mock mode (no API key needed).
process.env.MOCK = '1';
const fsx = require('fs'), osx = require('os'), pathx = require('path');
const PDIR = fsx.mkdtempSync(pathx.join(osx.tmpdir(), 'practice-'));
fsx.mkdirSync(pathx.join(PDIR, 'cam-test', 'audio'), { recursive: true });
fsx.writeFileSync(pathx.join(PDIR, 'cam-test', 'index.html'), '<html><head><title>Sample practice test</title></head></html>');
fsx.writeFileSync(pathx.join(PDIR, 'cam-test', 'audio', 'part1.mp3'), Buffer.from('0123456789'));
process.env.PRACTICE_DIR = PDIR;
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
  const list = await (await fetch(base + '/api/practice')).json();
  assert.deepStrictEqual(list.tests, [{ id: 'cam-test', title: 'Sample practice test', url: '/practice/cam-test/' }]);
  assert.strictEqual((await fetch(base + '/practice/cam-test/')).status, 200);
  const part = await fetch(base + '/practice/cam-test/audio/part1.mp3', { headers: { Range: 'bytes=2-5' } });
  assert.strictEqual(part.status, 206);
  assert.strictEqual(await part.text(), '2345');
  assert.strictEqual(part.headers.get('content-type'), 'audio/mpeg');
  assert.strictEqual((await fetch(base + '/practice/..%2f..%2fetc%2fpasswd')).status, 404);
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
