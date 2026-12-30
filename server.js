// Zero-dependency server: serves the site and proxies marking calls to OpenAI.
// Run: node server.js   (Node 20+; reads .env if present)
const http = require('http');
const fs = require('fs');
const path = require('path');

// Minimal .env loader (no dependency)
const envFile = path.join(__dirname, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

const ai = require('./src/openai');
const S = require('./src/scoring');

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1'; // Docker sets 0.0.0.0
const PUBLIC = path.join(__dirname, 'public');
const MAX_JSON = 2 * 1024 * 1024; // essays + optional chart image
const MAX_AUDIO = 25 * 1024 * 1024; // OpenAI transcription upload limit
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(Object.assign(new Error('Upload too large'), { status: 413 }));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function send(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(obj));
}

async function markWriting(body) {
  const task = body.task === 'task1' ? 'task1' : 'task2';
  const response = String(body.response || '').trim();
  if (!response) throw Object.assign(new Error('Paste your answer first.'), { status: 400 });
  const input = S.buildWritingInput({ task, prompt: String(body.prompt || ''), response });
  const image = typeof body.image === 'string' && body.image.startsWith('data:image/') ? body.image : null;
  const decision = await ai.decide({ input, image, questions: S.buildQuestions(task), rules: S.EXAMINER_RULES });
  const result = S.parseAnswers(task, decision);
  result.wordCount = S.countWords(response);
  if (body.feedback !== false) result.feedback = await ai.explain({ module: task, input, result }).catch((e) => `Feedback unavailable: ${e.message}`);
  return result;
}

async function markSpeaking(body) {
  const transcript = String(body.transcript || '').trim();
  if (!transcript) throw Object.assign(new Error('No transcript to mark.'), { status: 400 });
  if (S.countWords(transcript) < 8) throw Object.assign(new Error('Too little speech to mark (under 8 words). Check that your microphone recorded you.'), { status: 400 });
  const input = S.buildSpeakingInput({ part: body.part, questions: String(body.questions || ''), transcript, metrics: body.metrics || null });
  const decision = await ai.decide({ input, questions: S.buildQuestions('speaking'), rules: S.EXAMINER_RULES });
  const result = S.parseAnswers('speaking', decision);
  // Optional human pronunciation band (e.g. from a teacher) replaces the text-based estimate.
  const hasOverride = body.pronunciationOverride != null && body.pronunciationOverride !== '';
  const override = Number(body.pronunciationOverride);
  if (hasOverride && Number.isFinite(override) && override >= 1 && override <= 9) {
    const p = result.criteria.find((c) => c.code === 'P');
    if (p) Object.assign(p, { band: override, overridden: true, refused: false });
    const bands = result.criteria.map((c) => c.band);
    if (bands.every((b) => typeof b === 'number')) result.overall = S.roundIelts(bands.reduce((a, b) => a + b, 0) / bands.length);
  }
  if (body.feedback !== false) result.feedback = await ai.explain({ module: 'speaking', input, result }).catch((e) => `Feedback unavailable: ${e.message}`);
  return result;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/api/status') {
      return send(res, 200, { mock: ai.isMock(), provider: ai.PROVIDER, decisionModel: ai.DECISION_MODEL, transcribeModel: ai.transcribeReady() ? (ai.TRANSCRIBE_BASE ? 'local whisper' : ai.TRANSCRIBE_MODEL) : null, feedbackModel: process.env.FEEDBACK === '0' ? null : ai.FEEDBACK_MODEL });
    }
    if (req.method === 'POST' && url.pathname === '/api/mark/writing') {
      const body = JSON.parse((await readBody(req, MAX_JSON)).toString('utf8') || '{}');
      return send(res, 200, await markWriting(body));
    }
    if (req.method === 'POST' && url.pathname === '/api/transcribe') {
      const buffer = await readBody(req, MAX_AUDIO);
      if (!buffer.length) return send(res, 400, { error: 'Empty audio.' });
      const filename = path.basename(url.searchParams.get('filename') || 'answer.webm');
      const t = await ai.transcribe({ buffer, filename, mime: req.headers['content-type'] });
      // Whisper "hears" words like "you" in silence; flag recordings with almost no speech.
      if (S.countWords(t.text) < 8) t.warning = 'Almost no speech was detected. Check your microphone and record again.';
      return send(res, 200, t);
    }
    if (req.method === 'POST' && url.pathname === '/api/mark/speaking') {
      const body = JSON.parse((await readBody(req, MAX_JSON)).toString('utf8') || '{}');
      return send(res, 200, await markSpeaking(body));
    }
    if (req.method === 'GET') {
      const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
      const file = path.normalize(path.join(PUBLIC, rel));
      if (!file.startsWith(PUBLIC + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, { error: 'Not found' });
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      return fs.createReadStream(file).pipe(res);
    }
    send(res, 404, { error: 'Not found' });
  } catch (e) {
    console.error(e);
    send(res, e.status && e.status < 500 ? e.status : 500, { error: e.message });
  }
});

if (require.main === module) {
  server.listen(PORT, HOST, () => {
    console.log(`IELTS marker on http://localhost:${PORT}  provider=${ai.PROVIDER} model=${ai.DECISION_MODEL}${ai.isMock() ? '  (demo mode: no model configured)' : ''}`);
  });
}

module.exports = { server, markWriting, markSpeaking };
