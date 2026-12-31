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

test('the Speaking interview puts the examiner\'s words around a test\'s questions', () => {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../public/common.js'), 'utf8'), ctx);
  const s = { topic: 'Rain', qs: ['Do you like rain? [Why/Why not?]', 'Does it rain a lot?'], card: 'Describe a storm you remember.', points: ['when it was'], end: 'and explain how you felt.', talk: [['Weather and work', ['Which jobs depend on it?']], ['TV forecasts', ['Are they useful? [Why?]']]] };
  const steps = JSON.parse(vm.runInContext(`JSON.stringify(interview(${JSON.stringify(s)}))`, ctx));
  assert.deepStrictEqual(steps.map((x) => x.part), [0, 0, 0, 0, 1, 2, 2]);
  assert.deepStrictEqual(steps[2].say, ['Now, let\u2019s talk about rain.', 'Do you like rain? Why, or why not?']);
  assert.strictEqual(steps[2].q, s.qs[0]); // on screen as printed
  assert.strictEqual(steps[4].say[1], 'I\u2019d like you to describe a storm you remember.');
  assert.deepStrictEqual(steps[6].say, ['Now, let\u2019s talk about TV forecasts.', 'Are they useful? Why?']);
});
