// All model calls live here. API keys never leave the server.
//
// Two providers:
//   * "chat"   - any OpenAI-compatible chat endpoint, direct or through a gateway
//                (set LLM_BASE_URL + LLM_API_KEY + LLM_MODEL). Decisions are emulated per question
//                with one-token answers and logprobs, see src/chat-decide.js.
//   * "openai" - OpenAI's Decisions API (set OPENAI_API_KEY).
// With neither, the app runs in demo mode with placeholder scores.
const chatDecide = require('./chat-decide');

const BASE = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
const PROVIDER = process.env.LLM_BASE_URL ? 'chat' : process.env.OPENAI_API_KEY ? 'openai' : 'mock';
const DECISION_MODEL = PROVIDER === 'chat' ? chatDecide.MODEL() : process.env.DECISION_MODEL || 'gpt-6-luna';
const FEEDBACK_MODEL = PROVIDER === 'chat' ? chatDecide.MODEL() : process.env.FEEDBACK_MODEL || 'gpt-6.2-sol';
// Transcription: a local Whisper server (TRANSCRIBE_BASE_URL) or OpenAI.
const TRANSCRIBE_BASE = (process.env.TRANSCRIBE_BASE_URL || '').replace(/\/+$/, '');
const TRANSCRIBE_MODEL = process.env.TRANSCRIBE_MODEL || 'whisper-1';

const isMock = () => process.env.MOCK === '1' || PROVIDER === 'mock';
const transcribeMock = () => process.env.MOCK === '1' || PROVIDER === 'mock';
const transcribeReady = () => transcribeMock() || !!TRANSCRIBE_BASE || !!process.env.OPENAI_API_KEY;

async function call(path, init, base = BASE, key = process.env.OPENAI_API_KEY) {
  const res = await fetch(`${base}${path}`, {
    ...init,
    headers: { ...(key ? { Authorization: `Bearer ${key}` } : {}), ...(init.headers || {}) },
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`OpenAI ${path} failed (${res.status}): ${text.slice(0, 500)}`);
    err.status = res.status;
    throw err;
  }
  return JSON.parse(text);
}

// --- Decisions API: one request carries every criterion as its own question ---
async function decide({ input, image, questions, rules }) {
  if (isMock()) return mockDecision(input, questions);
  if (PROVIDER === 'chat') return chatDecide.decide({ input, questions, rules });
  let body = { model: DECISION_MODEL, input, questions, prompt_cache_key: 'ielts-marker' };
  if (image) {
    body.input = [
      {
        role: 'user',
        content: [
          { type: 'input_text', text: input },
          { type: 'input_image', image_url: image },
        ],
      },
    ];
  }
  return call('/decisions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

// --- Transcription with word timings (for fluency metrics) ---
const FILLER_PROMPT = 'Umm, let me think like, hmm... Okay, uh, here is what I am, er, like, thinking.';

async function transcribe({ buffer, filename, mime }) {
  if (transcribeMock()) return mockTranscript();
  if (!transcribeReady()) {
    throw Object.assign(new Error('Speech-to-text is not set up. Set TRANSCRIBE_BASE_URL (Docker does this for you) or OPENAI_API_KEY.'), { status: 503 });
  }
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mime || 'audio/webm' }), filename || 'answer.webm');
  form.append('model', TRANSCRIBE_MODEL);
  form.append('language', 'en');
  form.append('prompt', FILLER_PROMPT); // nudges the model to keep fillers like "um"
  if (!TRANSCRIBE_MODEL.startsWith('gpt-')) {
    // whisper-1 and local Whisper servers return word timings this way
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'word');
  }
  const data = TRANSCRIBE_BASE
    ? await call('/audio/transcriptions', { method: 'POST', body: form }, TRANSCRIBE_BASE, process.env.TRANSCRIBE_API_KEY)
    : await call('/audio/transcriptions', { method: 'POST', body: form });
  return { text: data.text, metrics: speechMetrics(data) };
}

const FILLERS = new Set(['um', 'umm', 'uh', 'uhm', 'er', 'erm', 'ah', 'hmm', 'mm']);

function speechMetrics(data) {
  const words = Array.isArray(data.words) ? data.words : null;
  const tokens = String(data.text || '').toLowerCase().match(/[a-z']+/g) || [];
  let repetitions = 0;
  for (let i = 1; i < tokens.length; i++) if (tokens[i] === tokens[i - 1]) repetitions++;
  const fillers = tokens.filter((t) => FILLERS.has(t)).length;
  if (!words || !words.length) {
    return { words: tokens.length, fillers, repetitions, durationSec: data.duration ?? null, wpm: null, pausesOver1s: null, pausesOver2s: null, longestPauseSec: null };
  }
  let p1 = 0, p2 = 0, longest = 0;
  for (let i = 1; i < words.length; i++) {
    const gap = words[i].start - words[i - 1].end;
    if (gap > 1) p1++;
    if (gap > 2) p2++;
    longest = Math.max(longest, gap);
  }
  const speaking = words[words.length - 1].end - words[0].start;
  const duration = data.duration ?? speaking;
  return {
    words: words.length,
    durationSec: Number(duration.toFixed(1)),
    wpm: speaking > 0 ? Math.round((words.length / speaking) * 60) : null,
    pausesOver1s: p1,
    pausesOver2s: p2,
    longestPauseSec: Number(longest.toFixed(1)),
    fillers,
    repetitions,
  };
}

// --- Optional written feedback. The bands are already decided and passed in as fixed facts. ---
async function explain({ module, input, result }) {
  if (process.env.FEEDBACK === '0') return null;
  if (isMock()) return 'Demo mode: written feedback appears here once a model is configured.';
  const bands = result.criteria.map((c) => `${c.name}: Band ${c.band}`).join('; ');
  const failed = result.checks.filter((c) => c.probability != null).map((c) => `- ${c.text} -> ${Math.round(c.probability * 100)}% likely`).join('\n');
  const instructions = [
    'You are an IELTS examiner writing feedback for a learner.',
    `The bands have ALREADY been decided and are final: ${bands}. Do not re-score or suggest a different band.`,
    'For each criterion: explain in 2-3 sentences why it sits at that band, then list up to 5 specific issues as "original -> correction", then give the single most useful change to reach the next band.',
    'Put each issue under the criterion it belongs to: grammar errors (agreement, tense, articles) only under Grammatical Range and Accuracy; word choice, collocation and spelling only under Lexical Resource; ideas, position and support under Task Response/Achievement; linking and paragraphing under Coherence and Cohesion. Do not repeat the same issue in two sections.',
    'Quote the candidate EXACTLY: copy the words character for character from the response. Never invent or paraphrase a quotation; if you cannot quote, describe the issue instead.',
    'Be concise and concrete. Use Markdown headings per criterion. Only mention fillers, errors or words that actually appear in the candidate\'s text.',
    `Decision-model checks:\n${failed}`,
  ].join('\n');
  if (PROVIDER === 'chat') return chatDecide.generate({ instructions, input });
  const data = await call('/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: FEEDBACK_MODEL, instructions, input }),
  });
  if (typeof data.output_text === 'string') return data.output_text;
  return (data.output || [])
    .flatMap((o) => o.content || [])
    .map((c) => c.text || '')
    .join('\n')
    .trim();
}

// --- Mock mode so the site can be tried without a key ---
function hash(s) {
  let h = 0;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}
function mockDecision(input, questions) {
  const h = hash(input);
  const answers = questions.map((q, i) => {
    if (q.type === 'score') {
      const score = 5 + ((h >> i) % 25) / 10; // 5.0 - 7.4
      return { type: 'score', name: q.name, score, confidence: 0.6 + ((h >> (i + 3)) % 30) / 100 };
    }
    return { type: 'predicate', name: q.name, probability: ((h >> (i + 1)) % 100) / 100 };
  });
  return { model: 'mock', answers, usage: { input_tokens: Math.round(input.length / 4), output_tokens: 0 } };
}
function mockTranscript() {
  return {
    text: 'Um, I think my hometown is, uh, quite a peaceful place. It is famous for its beaches and, like, the seafood is really fresh.',
    metrics: { words: 24, durationSec: 11.2, wpm: 129, pausesOver1s: 2, pausesOver2s: 0, longestPauseSec: 1.4, fillers: 3, repetitions: 0 },
  };
}

module.exports = { transcribeReady, decide, transcribe, explain, speechMetrics, isMock, PROVIDER, DECISION_MODEL, TRANSCRIBE_MODEL, FEEDBACK_MODEL, TRANSCRIBE_BASE };
