const test = require('node:test');
const assert = require('node:assert');
const S = require('../src/scoring');
const { speechMetrics } = require('../src/openai');

test('IELTS rounding: .25 up to .5, .75 up to whole', () => {
  assert.strictEqual(S.roundIelts(6.125), 6);
  assert.strictEqual(S.roundIelts(6.25), 6.5);
  assert.strictEqual(S.roundIelts(6.5), 6.5);
  assert.strictEqual(S.roundIelts(6.75), 7);
});

test('every criterion is a 10-level score question (bands 0-9)', () => {
  for (const m of ['task1', 'task2', 'speaking']) {
    const qs = S.buildQuestions(m).filter((q) => q.type === 'score');
    assert.strictEqual(qs.length, 4, m);
    for (const q of qs) {
      assert.strictEqual(q.levels.length, 10);
      assert.strictEqual(q.levels[0].label, 'Band 0');
      assert.strictEqual(q.levels[9].label, 'Band 9');
    }
  }
});

test('question count stays within the 400-question limit and names are unique', () => {
  for (const m of ['task1', 'task2', 'speaking']) {
    const qs = S.buildQuestions(m);
    assert.ok(qs.length <= 400);
    assert.strictEqual(new Set(qs.map((q) => q.name)).size, qs.length);
  }
});

test('parseAnswers maps scores to bands and averages', () => {
  const r = S.parseAnswers('task2', {
    answers: [
      { type: 'score', name: 'band_TR', score: 6.4, confidence: 0.7 },
      { type: 'score', name: 'band_CC', score: 6.6 },
      { type: 'score', name: 'band_LR', score: 6.0 },
      { type: 'score', name: 'band_GRA', score: 5.6 },
      { type: 'predicate', name: 't2_position', probability: 0.2 },
    ],
  });
  assert.deepStrictEqual(r.criteria.map((c) => c.band), [6, 7, 6, 6]);
  assert.strictEqual(r.overall, 6.5); // mean 6.25 -> 6.5
  assert.strictEqual(r.criteria[0].borderline, true);
  assert.strictEqual(r.checks.find((c) => c.name === 't2_position').probability, 0.2);
});

test('refusal on one criterion leaves overall empty', () => {
  const r = S.parseAnswers('speaking', { answers: [{ type: 'refusal', name: 'band_FC', refusal: 'x' }] });
  assert.strictEqual(r.overall, null);
  assert.ok(r.criteria[0].refused);
});

test('writing input flags under-length answers', () => {
  const t = S.buildWritingInput({ task: 'task1', prompt: 'p', response: 'too short' });
  assert.match(t, /UNDER LENGTH/);
});

test('Task 2 counts double in the writing band', () => {
  assert.strictEqual(S.combineWriting(6, 7), 6.5); // 6.67 -> 6.5
  assert.strictEqual(S.combineWriting(6.5, 7), 7); // 6.83 -> 7
  assert.strictEqual(S.combineWriting(7, 6), 6.5); // 6.33 -> 6.5
});

test('speech metrics from word timestamps', () => {
  const m = speechMetrics({
    text: 'um I I like it',
    duration: 5,
    words: [
      { word: 'um', start: 0, end: 0.3 }, { word: 'I', start: 1.5, end: 1.6 },
      { word: 'I', start: 1.7, end: 1.8 }, { word: 'like', start: 4.0, end: 4.3 }, { word: 'it', start: 4.4, end: 4.6 },
    ],
  });
  assert.strictEqual(m.fillers, 1);
  assert.strictEqual(m.repetitions, 1);
  assert.strictEqual(m.pausesOver1s, 2);
  assert.strictEqual(m.pausesOver2s, 1);
});
