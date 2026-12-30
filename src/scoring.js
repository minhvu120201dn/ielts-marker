// Pure functions: build the Decisions API request and turn answers into bands.
// No network code here, so it is easy to unit-test.
const { CRITERIA, CHECKS } = require('./rubrics');

const EXAMINER_RULES = [
  'You are a trained IELTS examiner applying the official public band descriptors.',
  'Rate ONLY the criterion named in this question; ignore strengths or weaknesses that belong to other criteria.',
  'A band is awarded only when the response meets that band\'s descriptor as a whole. When the evidence sits between two bands, prefer the LOWER one: real examiners are conservative and AI raters tend to be generous by 0.5-1 band.',
  'Judge the candidate\'s own language only; language copied from the task prompt does not count as evidence of range.',
].join(' ');

function countWords(text) {
  const m = String(text || '').trim().match(/[A-Za-z0-9À-ɏ]+(?:['’-][A-Za-z0-9À-ɏ]+)*/g);
  return m ? m.length : 0;
}

function levelsFor(bands) {
  return bands.map((description, band) => ({ label: `Band ${band}`, description }));
}

// module: 'task1' | 'task2' | 'speaking'
function buildQuestions(module) {
  const criteria = CRITERIA[module];
  if (!criteria) throw new Error(`Unknown module: ${module}`);
  const questions = criteria.map((c) => ({
    type: 'score',
    name: `band_${c.code}`,
    instructions:
      `${EXAMINER_RULES}\nCriterion: ${c.name} (${c.code}).` +
      (c.lowReliability
        ? ' You only have a transcript and timing metrics, not audio. Infer pronunciation cautiously from speech rate, pause patterns and transcription problems; when unsure, choose band 6.'
        : '') +
      ' Choose the band whose descriptor best fits.',
    levels: levelsFor(c.bands),
  }));
  const checkSet = module === 'speaking' ? CHECKS.speaking : [...CHECKS[module], ...CHECKS.writing];
  for (const chk of checkSet) {
    questions.push({ type: 'predicate', name: chk.name, instructions: chk.text });
  }
  return questions;
}

function buildWritingInput({ task, prompt, response }) {
  const words = countWords(response);
  const minWords = task === 'task1' ? 150 : 250;
  const label = task === 'task1' ? 'IELTS Academic Writing Task 1' : 'IELTS Writing Task 2';
  return [
    `${label}`,
    `Measured word count: ${words} (minimum ${minWords}).` +
      (words < minWords ? ` The response is UNDER LENGTH, which limits the ${task === 'task1' ? 'Task Achievement' : 'Task Response'} band.` : ''),
    '',
    '=== TASK PROMPT ===',
    prompt || '(not provided)',
    '',
    '=== CANDIDATE RESPONSE ===',
    response,
  ].join('\n');
}

function buildSpeakingInput({ part, questions, transcript, metrics }) {
  const lines = [
    `IELTS Speaking${part ? ' Part ' + part : ''}`,
    '',
    '=== EXAMINER QUESTION(S) ===',
    questions || '(not provided)',
    '',
    '=== DELIVERY METRICS (measured from the audio) ===',
  ];
  if (metrics) {
    lines.push(
      `Duration: ${metrics.durationSec}s; words: ${metrics.words}; speech rate: ${metrics.wpm} words/min`,
      `Pauses over 1s: ${metrics.pausesOver1s}; pauses over 2s: ${metrics.pausesOver2s}; longest pause: ${metrics.longestPauseSec}s`,
      `Filler words (um/uh/er/like...): ${metrics.fillers}; immediate word repetitions: ${metrics.repetitions}`,
      'Typical reference: band 7+ speakers usually manage 120-170 wpm with few long pauses.'
    );
  } else {
    lines.push('(no timing metrics available)');
  }
  lines.push('', '=== TRANSCRIPT (verbatim, fillers kept) ===', transcript);
  return lines.join('\n');
}

// IELTS rounding for an average: .25 rounds up to .5, .75 rounds up to the next whole band.
function roundIelts(x) {
  const whole = Math.floor(x);
  const frac = x - whole;
  if (frac < 0.25) return whole;
  if (frac < 0.75) return whole + 0.5;
  return whole + 1;
}

function parseAnswers(module, decision) {
  const answers = Array.isArray(decision?.answers) ? decision.answers : [];
  const byName = Object.fromEntries(answers.map((a) => [a.name, a]));
  const criteria = CRITERIA[module].map((c) => {
    const a = byName[`band_${c.code}`];
    if (!a || a.type === 'refusal' || typeof a.score !== 'number') {
      return { code: c.code, name: c.name, refused: true, reason: a?.refusal || 'No answer returned' };
    }
    const raw = Math.max(0, Math.min(9, a.score));
    const band = Math.round(raw);
    return {
      code: c.code,
      name: c.name,
      raw: Number(raw.toFixed(2)),
      band,
      confidence: typeof a.confidence === 'number' ? Number(a.confidence.toFixed(2)) : null,
      borderline: Math.abs(raw - band) >= 0.3,
      descriptor: c.bands[band],
      lowReliability: !!c.lowReliability,
    };
  });
  const checkSet = module === 'speaking' ? CHECKS.speaking : [...CHECKS[module], ...CHECKS.writing];
  const checks = checkSet.map((chk) => {
    const a = byName[chk.name];
    const p = a && a.type !== 'refusal' && typeof a.probability === 'number' ? a.probability : null;
    return { name: chk.name, criterion: chk.criterion, text: chk.text, negative: !!chk.negative, probability: p == null ? null : Number(p.toFixed(2)) };
  });
  const rated = criteria.filter((c) => !c.refused);
  const overall = rated.length === criteria.length ? roundIelts(rated.reduce((s, c) => s + c.band, 0) / rated.length) : null;
  return { criteria, checks, overall, usage: decision?.usage || null };
}

// Writing Task 2 counts twice as much as Task 1.
function combineWriting(task1Overall, task2Overall) {
  if (task1Overall == null || task2Overall == null) return null;
  return roundIelts((task1Overall + 2 * task2Overall) / 3);
}

module.exports = {
  EXAMINER_RULES,
  buildQuestions,
  buildWritingInput,
  buildSpeakingInput,
  parseAnswers,
  roundIelts,
  combineWriting,
  countWords,
};
