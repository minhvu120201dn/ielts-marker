// "Decision model" on top of any OpenAI-compatible chat endpoint: a provider's own
// API, a self-hosted server such as vLLM, or a gateway in front of either.
//
// It reproduces what the OpenAI Decisions API does:
//   * every question (criterion band or yes/no check) is answered by its own call,
//   * the answer is ONE token (a band digit, or Yes/No),
//   * the token log-probabilities give a probability per band, so the band score
//     is a probability-weighted average with a confidence, not a single guess.
// Every call starts with the same prefix (all criteria + descriptors + the candidate's
// answer), so the server's prefix cache makes the extra calls cheap.
// If the endpoint does not return logprobs, it falls back to the generated digit.

const BASE = () => (process.env.LLM_BASE_URL || '').replace(/\/+$/, '');
const MODEL = () => process.env.LLM_MODEL || '';
const CONCURRENCY = () => Math.max(1, Number(process.env.LLM_CONCURRENCY || 4));
// Logprobs vary a little between runs even at temperature 0, so each band
// question is asked several times and the probabilities are averaged.
const SAMPLES = () => Math.max(1, Number(process.env.LLM_SAMPLES || 3));
// How to switch off "thinking" on reasoning models (answers must be one token):
//   off (default)          -> send nothing
//   reasoning_effort       -> "reasoning_effort": "none"
//   chat_template_kwargs   -> "chat_template_kwargs": {"enable_thinking": false}  (vLLM chat templates)
const THINKING_PARAM = () => process.env.LLM_THINKING_PARAM || 'off';
// Optional extra request headers as JSON, for endpoints that need them.
function extraHeaders() {
  try {
    return JSON.parse(process.env.LLM_EXTRA_HEADERS || '{}');
  } catch {
    throw new Error('LLM_EXTRA_HEADERS must be a JSON object of header names and values');
  }
}

async function chat(body) {
  if (!MODEL()) throw Object.assign(new Error('Set LLM_MODEL in .env to the model id your endpoint serves.'), { status: 500 });
  const payload = { model: MODEL(), temperature: 0, ...body };
  const tp = THINKING_PARAM();
  if (tp === 'reasoning_effort') payload.reasoning_effort = 'none';
  else if (tp === 'chat_template_kwargs') payload.chat_template_kwargs = { enable_thinking: false };
  const res = await fetch(`${BASE()}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.LLM_API_KEY}`, ...extraHeaders() },
    body: JSON.stringify(payload),
  });
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(`LLM gateway failed (${res.status}): ${text.slice(0, 400)}`), { status: 502 });
  return JSON.parse(text);
}

const stripThink = (s) => String(s || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    })
  );
  return out;
}

function rubricText(questions) {
  const parts = ['ALL MARKING CRITERIA AND BAND DESCRIPTORS'];
  for (const q of questions.filter((q) => q.type === 'score')) {
    parts.push(`\n## ${q.name}`);
    q.levels.forEach((l) => parts.push(`${l.label}: ${l.description}`));
  }
  return parts.join('\n');
}

// Probability distribution over allowed answer tokens from the first generated token.
function distribution(choice, allowed) {
  const first = choice?.logprobs?.content?.[0];
  const cands = first?.top_logprobs?.length ? first.top_logprobs : first ? [first] : [];
  const probs = {};
  for (const c of cands) {
    const key = normalise(c.token, allowed);
    if (key != null) probs[key] = (probs[key] || 0) + Math.exp(c.logprob);
  }
  const total = Object.values(probs).reduce((a, b) => a + b, 0);
  if (!total) return null;
  for (const k of Object.keys(probs)) probs[k] /= total;
  return probs;
}

function normalise(token, allowed) {
  const t = String(token || '').trim().toLowerCase();
  return allowed.includes(t) ? t : null;
}

const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];

async function answerScore(prefix, input, q) {
  const runs = [];
  for (let i = 0; i < SAMPLES(); i++) runs.push(await answerScoreOnce(prefix, input, q));
  const ok = runs.filter((r) => r.type === 'score');
  if (!ok.length) return runs[0];
  const usage = runs.reduce((u, r) => ({ prompt_tokens: u.prompt_tokens + (r.usage?.prompt_tokens || 0), completion_tokens: u.completion_tokens + (r.usage?.completion_tokens || 0) }), { prompt_tokens: 0, completion_tokens: 0 });
  const withProbs = ok.filter((r) => r.probabilities);
  if (withProbs.length) {
    const avg = {};
    for (const r of withProbs) for (const [k, p] of Object.entries(r.probabilities)) avg[k] = (avg[k] || 0) + p / withProbs.length;
    const score = Object.entries(avg).reduce((s, [k, p]) => s + Number(k) * p, 0);
    return { type: 'score', name: q.name, score, confidence: Math.max(...Object.values(avg)), probabilities: avg, samples: withProbs.length, usage };
  }
  const score = ok.reduce((s, r) => s + r.score, 0) / ok.length;
  return { type: 'score', name: q.name, score, confidence: null, samples: ok.length, usage };
}

async function answerScoreOnce(prefix, input, q) {
  const n = q.levels.length;
  const allowed = DIGITS.slice(0, n);
  const data = await chat({
    messages: [
      { role: 'system', content: prefix },
      {
        role: 'user',
        content: `${input}\n\n=== QUESTION: ${q.name} ===\n${q.instructions}\nReply with ONLY the band number (0-${n - 1}), nothing else.`,
      },
    ],
    max_tokens: 3,
    logprobs: true,
    top_logprobs: 20,
  });
  const choice = data.choices?.[0];
  const probs = distribution(choice, allowed);
  if (probs) {
    const score = Object.entries(probs).reduce((s, [k, p]) => s + Number(k) * p, 0);
    return { type: 'score', name: q.name, score, confidence: Math.max(...Object.values(probs)), probabilities: probs, usage: data.usage };
  }
  const m = stripThink(choice?.message?.content).match(/\d/);
  if (!m) return { type: 'refusal', name: q.name, refusal: `Unexpected reply: ${stripThink(choice?.message?.content).slice(0, 80)}` };
  return { type: 'score', name: q.name, score: Number(m[0]), confidence: null, usage: data.usage };
}

async function answerPredicate(prefix, input, q) {
  const runs = [];
  for (let i = 0; i < SAMPLES(); i++) runs.push(await answerPredicateOnce(prefix, input, q));
  const ok = runs.filter((r) => r.type === 'predicate');
  if (!ok.length) return runs[0];
  const usage = runs.reduce((u, r) => ({ prompt_tokens: u.prompt_tokens + (r.usage?.prompt_tokens || 0), completion_tokens: u.completion_tokens + (r.usage?.completion_tokens || 0) }), { prompt_tokens: 0, completion_tokens: 0 });
  return { type: 'predicate', name: q.name, probability: ok.reduce((s, r) => s + r.probability, 0) / ok.length, samples: ok.length, usage };
}

async function answerPredicateOnce(prefix, input, q) {
  const data = await chat({
    messages: [
      { role: 'system', content: prefix },
      { role: 'user', content: `${input}\n\n=== YES/NO CHECK: ${q.name} ===\nStatement: ${q.instructions}\nIs this statement true for the candidate's response? Reply with ONLY "Yes" or "No".` },
    ],
    max_tokens: 2,
    logprobs: true,
    top_logprobs: 20,
  });
  const choice = data.choices?.[0];
  const probs = distribution(choice, ['yes', 'no']);
  if (probs) return { type: 'predicate', name: q.name, probability: probs.yes || 0, usage: data.usage };
  const txt = stripThink(choice?.message?.content).toLowerCase();
  if (txt.startsWith('yes')) return { type: 'predicate', name: q.name, probability: 1, usage: data.usage };
  if (txt.startsWith('no')) return { type: 'predicate', name: q.name, probability: 0, usage: data.usage };
  return { type: 'refusal', name: q.name, refusal: 'Unexpected reply' };
}

// Same contract as the OpenAI Decisions API: returns { model, answers, usage }.
async function decide({ input, questions, rules }) {
  const prefix = `${rules}\n\n${rubricText(questions)}`;
  const answers = await pool(questions, CONCURRENCY(), (q) =>
    (q.type === 'score' ? answerScore(prefix, input, q) : answerPredicate(prefix, input, q)).catch((e) => ({
      type: 'refusal',
      name: q.name,
      refusal: e.message,
    }))
  );
  const usage = answers.reduce(
    (u, a) => ({ input_tokens: u.input_tokens + (a.usage?.prompt_tokens || 0), output_tokens: u.output_tokens + (a.usage?.completion_tokens || 0) }),
    { input_tokens: 0, output_tokens: 0 }
  );
  answers.forEach((a) => delete a.usage);
  const failed = answers.filter((a) => a.type === 'refusal');
  if (failed.length === answers.length) throw Object.assign(new Error(failed[0].refusal), { status: 502 });
  return { model: MODEL(), answers, usage };
}

async function generate({ instructions, input, maxTokens = Number(process.env.FEEDBACK_MAX_TOKENS || 3000) }) {
  const data = await chat({
    messages: [
      { role: 'system', content: instructions },
      { role: 'user', content: input },
    ],
    max_tokens: maxTokens,
    temperature: 0.2,
  });
  const choice = data.choices?.[0];
  const text = stripThink(choice?.message?.content);
  return choice?.finish_reason === 'length' ? `${text}\n\n_(Feedback was cut off at the length limit.)_` : text;
}

module.exports = { decide, generate, distribution, MODEL };
