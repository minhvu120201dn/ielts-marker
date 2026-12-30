// The practice engine is plain browser code; check that it parses and that the server serves what a test page loads.
process.env.MOCK = '1';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { server } = require('../server');

test('practice pages can load the shared design and engine', async (t) => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const f of ['style.css', 'test.css', 'common.js', 'test.js', 'app.js', 'fonts/nunito.woff2', 'fonts/montserrat.woff2']) {
    assert.strictEqual((await fetch(`${base}/${f}`)).status, 200, f);
  }
  for (const f of ['common.js', 'test.js', 'app.js']) new vm.Script(fs.readFileSync(path.join(__dirname, '../public', f), 'utf8'), { filename: f });
});
