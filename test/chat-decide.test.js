// Tests the OpenAI-compatible "decision" emulation against a fake endpoint.
const test = require('node:test');
const assert = require('node:assert');
const http = require('http');

function fakeGateway(handler) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    let b = '';
    req.on('data', (c) => (b += c));
    req.on('end', () => {
      const body = JSON.parse(b);
      seen.push({ body, auth: req.headers.authorization, extra: req.headers['x-extra'] });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(handler(body)));
    });
  });
  return { srv, seen };
}

const lp = (pairs) => ({ content: [{ token: pairs[0][0], logprob: Math.log(pairs[0][1]), top_logprobs: pairs.map(([t, p]) => ({ token: t, logprob: Math.log(p) })) }] });

async function withGateway(handler, fn) {
  const { srv, seen } = fakeGateway(handler);
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  process.env.LLM_BASE_URL = `http://127.0.0.1:${srv.address().port}/v1`;
  process.env.LLM_API_KEY = 'test-key';
  process.env.LLM_MODEL = 'test-model';
  process.env.LLM_THINKING_PARAM = 'reasoning_effort';
  process.env.LLM_EXTRA_HEADERS = '{"x-extra":"on"}';
  delete require.cache[require.resolve('../src/chat-decide')];
  try { await fn(require('../src/chat-decide'), seen); } finally { srv.close(); }
}

const S = require('../src/scoring');

test('band score = probability-weighted digits; predicates from Yes/No', async () => {
  await withGateway(
    (body) => {
      const isCheck = body.messages[1].content.includes('YES/NO CHECK');
      const logprobs = isCheck ? lp([['Yes', 0.7], ['No', 0.3]]) : lp([['6', 0.6], ['7', 0.3], ['5', 0.1], ['The', 0.01]]);
      return { choices: [{ message: { content: isCheck ? 'Yes' : '6' }, logprobs }], usage: { prompt_tokens: 100, completion_tokens: 1 } };
    },
    async (cd, seen) => {
      const qs = S.buildQuestions('task2');
      const d = await cd.decide({ input: 'essay', questions: qs, rules: S.EXAMINER_RULES });
      const tr = d.answers.find((a) => a.name === 'band_TR');
      assert.ok(Math.abs(tr.score - (6 * 0.6 + 7 * 0.3 + 5 * 0.1) / 1.0) < 0.02, String(tr.score));
      assert.ok(Math.abs(tr.confidence - 0.6) < 0.01);
      assert.ok(Math.abs(d.answers.find((a) => a.name === 't2_position').probability - 0.7) < 0.01);
      assert.strictEqual(seen.length, qs.length * 3); // every question sampled 3x
      assert.strictEqual(seen[0].auth, 'Bearer test-key');
      assert.strictEqual(seen[0].body.reasoning_effort, 'none');
      assert.strictEqual(seen[0].extra, 'on'); // LLM_EXTRA_HEADERS applied
      // every call shares the same prefix containing ALL criteria
      const sys = new Set(seen.map((s) => s.body.messages[0].content));
      assert.strictEqual(sys.size, 1);
      for (const c of ['band_TR', 'band_CC', 'band_LR', 'band_GRA']) assert.ok([...sys][0].includes(c));
      assert.strictEqual(d.usage.input_tokens, 100 * seen.length);
      const parsed = S.parseAnswers('task2', d);
      assert.strictEqual(parsed.criteria[0].band, 6);
    }
  );
});

test('falls back to the generated digit when logprobs are missing', async () => {
  await withGateway(
    (body) => ({ choices: [{ message: { content: body.messages[1].content.includes('YES/NO') ? 'No' : '<think></think>7' } }] }),
    async (cd) => {
      const d = await cd.decide({ input: 'x', questions: S.buildQuestions('speaking'), rules: '' });
      assert.strictEqual(d.answers.find((a) => a.name === 'band_FC').score, 7);
      assert.strictEqual(d.answers.find((a) => a.name === 'band_FC').confidence, null);
      assert.strictEqual(d.answers.find((a) => a.name === 's_long_turns').probability, 0);
    }
  );
});

test('feedback flags a reply cut off by the token limit', async () => {
  await withGateway(
    () => ({ choices: [{ message: { content: 'Partial feedback' }, finish_reason: 'length' }] }),
    async (cd) => {
      const t = await cd.generate({ instructions: 'x', input: 'y' });
      assert.match(t, /cut off/);
    }
  );
});
