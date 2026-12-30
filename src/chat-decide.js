// "Decision model" on top of any OpenAI-compatible chat endpoint (e.g. a Bifrost
// gateway serving Qwen through vLLM).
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
const MODEL = () => process.env.LLM_MODEL || 'vllm/qwen3.8-27b';
const CONCURRENCY = () => Math.max(1, Number(process.env.LLM_CONCURRENCY || 4));
// Qwen3-family models "think" before answering unless told not to.
const NO_THINK = () => process.env.LLM_DISABLE_THINKING !== '0';

async function chat(body) {
  const payload = { model: MODEL(), temperature: 0, ...body };
  if (NO_THINK()) payload.chat_template_kwargs = { enable_thinking: false, ...(payload.chat_template_kwargs || {}) };
  const res = await fetch(`${BASE()}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.LLM_API_KEY}` },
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

async function generate({ instructions, input, maxTokens = 1800 }) {
  const data = await chat({
    messages: [
      { role: 'system', content: instructions },
      { role: 'user', content: input },
    ],
    max_tokens: maxTokens,
    temperature: 0.2,
  });
  return stripThink(data.choices?.[0]?.message?.content);
}

module.exports = { decide, generate, distribution, MODEL };
