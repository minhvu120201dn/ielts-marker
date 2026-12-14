# IELTS Marker

A small website that marks **IELTS Writing (Task 1 and Task 2)** and **Speaking** with
OpenAI's **Decisions API** (`POST /v1/decisions`, model `gpt-6-luna`).

## Why a decision model instead of one big prompt

A single generative prompt ("rate this essay") lets the model blend criteria, drift
between runs and drift upward. Here every official criterion is its own
**`score` question** whose 10 ordered `levels` are the band descriptors for Band 0 to Band 9:

| Module | Criteria (one score question each) |
|---|---|
| Writing Task 1 | Task Achievement, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy |
| Writing Task 2 | Task Response, Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy |
| Speaking | Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation |

All questions go in **one request** with the same input, so the model sees every criterion
and descriptor, but answers each one separately. The API returns a probability-weighted score
over the levels (e.g. `6.4`) plus a confidence, which the site turns into a whole band and
flags as *borderline* when it sits near the middle of two bands.

Each request also asks yes/no **descriptor checks** (`predicate` questions), such as
"Is there a clear overview?" or "Are most sentences error-free?", so you can see *why* a band was given.

Overall bands use IELTS rounding (x.25 → x.5, x.75 → next band). Writing combines tasks with
Task 2 weighted double.

An optional second step asks a normal text model (`gpt-6.2-sol`) to write feedback and
corrections. It is told the bands are final, so it explains them but cannot change them.
Turn it off with `FEEDBACK=0`.

## Speaking and pronunciation

1. Record in the browser or upload a file (mp3, m4a, wav, webm; max 25 MB).
2. The server transcribes with `whisper-1` (word timestamps) and keeps fillers like "um".
3. It measures speech rate, pauses, fillers and repetitions and gives them to the decision model with the transcript.

**Pronunciation can't be judged reliably from text.** The Decisions API does not take audio,
so the Pronunciation band is an estimate from timing and transcription glitches, marked
"text-only estimate". If a teacher rates your pronunciation, enter it and it replaces the estimate.

## Run it

Needs Node 20 or newer. No packages to install.

```bash
cp .env.example .env      # put your OPENAI_API_KEY in .env
npm start                 # http://localhost:3000
```

Try it without a key: `npm run demo` (random placeholder scores).
Tests: `npm test`.

The API key stays in `.env` on the server and never reaches the browser. The server only listens
on `127.0.0.1`. If you deploy it publicly, add a login and rate limit first.

## Costs (December 2026 list prices)

Decisions: $0.10 per 1M input tokens, output free. One essay mark is about 4k input tokens
(descriptors included), well under $0.001. Feedback and transcription are billed at their own
model rates and cost more than the marking itself.

## Files

- `src/rubrics.js`: band descriptors (paraphrased from the public IELTS descriptors) and descriptor checks
- `src/scoring.js`: builds the Decisions request, parses answers, rounding
- `src/openai.js`: Decisions, transcription and feedback calls, plus demo mode
- `server.js`: zero-dependency HTTP server
- `public/`: the website

## Known limits

- The Decisions request/response field names follow OpenAI's published guide as of December 2026.
  If OpenAI changes them, adjust `src/openai.js` and `parseAnswers` in `src/scoring.js`.
- Scores are practice estimates, not official results. Compare a few against real examiner
  marks (for example Cambridge sample answers) before trusting them.
