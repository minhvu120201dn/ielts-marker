const $ = (id) => document.getElementById(id);
const lastWriting = { task1: null, task2: null };

// ---------- tabs & status ----------
// The tab is in the address (/#writing), so the practice test pages can link to it and Back works.
const TABS = ['practice', 'writing', 'speaking'];
function showTab() {
  const tab = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'practice';
  document.querySelectorAll('.panel').forEach((el) => el.classList.toggle('active', el.id === tab));
  document.querySelector('.site').innerHTML = siteHeader(tab);
  if (tab === 'practice') drawPractice();
  scrollTo(0, 0);
}
addEventListener('hashchange', showTab);
fetch('/api/status').then((r) => r.json()).then((s) => {
  const el = $('status');
  el.textContent = s.mock
    ? 'Demo mode: no model configured on the server, so scores are random placeholders.'
    : `Decision model: ${s.decisionModel} · Transcription: ${s.transcribeModel || 'not set up'}${s.feedbackModel ? ' · Feedback: ' + s.feedbackModel : ''}`;
  if (s.mock) el.classList.add('mock');
});

function busy(btn, on, text) {
  btn.disabled = on;
  if (on) { btn.dataset.label = btn.textContent; btn.textContent = text; } else if (btn.dataset.label) btn.textContent = btn.dataset.label;
}

// ---------- writing ----------
const wTask = $('w-task'), wResp = $('w-response');
function updateCount() {
  const n = countWords(wResp.value), min = wTask.value === 'task1' ? 150 : 250;
  $('w-count').textContent = `${n} words${n < min ? ` (minimum ${min})` : ''}`;
}
wResp.addEventListener('input', updateCount);
wTask.addEventListener('change', () => { $('w-image-wrap').classList.toggle('hidden', wTask.value !== 'task1'); updateCount(); });

const fileToDataURL = (f) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); });

$('w-mark').addEventListener('click', async () => {
  const btn = $('w-mark'), out = $('w-result');
  busy(btn, true, 'Marking…');
  out.innerHTML = '';
  try {
    const task = wTask.value;
    const img = task === 'task1' && $('w-image').files[0] ? await fileToDataURL($('w-image').files[0]) : null;
    const r = await postJSON('/api/mark/writing', { task, prompt: $('w-prompt').value, response: wResp.value, image: img, feedback: $('w-feedback').checked });
    renderResult(out, r, task === 'task1' ? 'Task 1 band' : 'Task 2 band');
    lastWriting[task] = r.overall;
    showCombined();
  } catch (e) {
    out.innerHTML = `<div class="error">${esc(e.message)}</div>`;
  } finally { busy(btn, false); }
});

function showCombined() {
  const { task1, task2 } = lastWriting, el = $('w-combined');
  if (task1 == null || task2 == null) return;
  el.classList.remove('hidden');
  el.innerHTML = `<b>Writing band (this session): ${roundIelts((task1 + 2 * task2) / 3)}</b> <span class="muted">Task 1 = ${task1}, Task 2 = ${task2}; Task 2 counts double.</span>`;
}

// ---------- speaking ----------
let audioBlob = null, audioName = 'answer.webm', recorder = null, timer = null;
const recBtn = $('s-record');

recBtn.addEventListener('click', async () => {
  if (recorder && recorder.state === 'recording') { recorder.stop(); return; }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const chunks = [];
    recorder = new MediaRecorder(stream);
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      clearInterval(timer);
      const type = recorder.mimeType || 'audio/webm';
      audioBlob = new Blob(chunks, { type });
      audioName = type.includes('mp4') ? 'answer.mp4' : type.includes('ogg') ? 'answer.ogg' : 'answer.webm';
      setAudio(audioBlob);
      recBtn.classList.remove('recording');
      recBtn.textContent = '● Record again';
    };
    recorder.start();
    const t0 = Date.now();
    timer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('s-timer').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 250);
    recBtn.classList.add('recording');
    recBtn.textContent = '■ Stop';
  } catch (e) {
    alert('Microphone not available: ' + e.message);
  }
});

$('s-file').addEventListener('change', (e) => {
  const f = e.target.files[0];
  if (!f) return;
  audioBlob = f; audioName = f.name;
  setAudio(f);
});

function setAudio(blob) {
  const a = $('s-audio');
  a.src = URL.createObjectURL(blob);
  a.classList.remove('hidden');
  $('s-transcribe').disabled = false;
}

let lastMetrics = null;
$('s-transcribe').addEventListener('click', async () => {
  const btn = $('s-transcribe');
  busy(btn, true, 'Transcribing…');
  try {
    const r = await fetch(`/api/transcribe?filename=${encodeURIComponent(audioName)}`, { method: 'POST', headers: { 'Content-Type': audioBlob.type || 'audio/webm' }, body: audioBlob });
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Transcription failed');
    $('s-transcript').value = data.text;
    lastMetrics = data.metrics;
    renderMetrics(data.metrics);
    $('s-result').innerHTML = data.warning ? `<div class="error">${esc(data.warning)}</div>` : '';
  } catch (e) {
    $('s-result').innerHTML = `<div class="error">${esc(e.message)}</div>`;
  } finally { busy(btn, false); }
});

function renderMetrics(m) {
  const el = $('s-metrics');
  if (!m) return el.classList.add('hidden');
  const item = (v, l) => `<div class="metric"><b>${v ?? '–'}</b><span>${l}</span></div>`;
  el.innerHTML = item(m.wpm, 'words / min') + item(m.durationSec != null ? m.durationSec + 's' : null, 'duration') + item(m.pausesOver1s, 'pauses > 1s') + item(m.longestPauseSec != null ? m.longestPauseSec + 's' : null, 'longest pause') + item(m.fillers, 'fillers (um, uh…)') + item(m.repetitions, 'repeated words');
  el.classList.remove('hidden');
}

$('s-mark').addEventListener('click', async () => {
  const btn = $('s-mark'), out = $('s-result');
  busy(btn, true, 'Marking…');
  out.innerHTML = '';
  try {
    const r = await postJSON('/api/mark/speaking', {
      part: $('s-part').value,
      questions: $('s-questions').value,
      transcript: $('s-transcript').value,
      metrics: lastMetrics,
      pronunciationOverride: $('s-pron').value === '' ? null : Number($('s-pron').value),
      feedback: $('s-feedback').checked,
    });
    renderResult(out, r, `Speaking Part ${$('s-part').value} band`);
  } catch (e) {
    out.innerHTML = `<div class="error">${esc(e.message)}</div>`;
  } finally { busy(btn, false); }
});

// ---------- practice test library ----------
let practiceTests = null, paper = '';

// What this browser has saved for one paper of a test.
function paperStatus(folder, k) {
  const s = practiceState(folder), o = s && s[k];
  if (!o || !o.started) return { text: 'New' };
  if (!o.done) return { text: 'In progress', got: true };
  const h = (s.hist || []).filter((x) => x.k === PAPERS[k].name).map(readAttempt).pop();
  if ('WS'.includes(k)) return { text: h && h.b != null ? `Band ${bandText(h.b)}` : k === 'W' ? 'Written' : 'Recorded', got: true, b: h && h.b, d: h && h.d };
  return { text: h && h.s != null ? (paper ? `${h.s}/40, band ${bandText(h.b)}` : `${h.s}/40`) : 'Done', got: true, b: h && h.b, d: h && h.d };
}

function drawPractice() {
  const list = $('p-list');
  if (!practiceTests) return;
  $('p-chips').innerHTML = [['', 'All papers', 'layers', ''], ...Object.entries(PAPERS).map(([k, p]) => [k, p.name, p.icon, 'sk-' + k])]
    .map(([k, name, ic, cls]) => `<button class="${cls}" data-paper="${k}" aria-pressed="${k === paper}">${icon(ic, 18)}${name}</button>`).join('');
  if (!practiceTests.length) {
    list.innerHTML = '<p class="empty">No practice tests installed. Put each test in its own folder inside <code>practice/</code> (each with an index.html), then reload.</p>';
    return;
  }

  // "Some Book 21, Test 2" becomes tile "Test 2" on the card "Some Book 21". Newest book first.
  const books = new Map();
  for (const t of practiceTests) {
    const cut = t.title.lastIndexOf(', '), book = cut > 0 ? t.title.slice(0, cut) : t.title;
    if (!books.has(book)) books.set(book, []);
    books.get(book).push({ ...t, label: cut > 0 ? t.title.slice(cut + 2) : 'Open the test' });
  }
  const order = (a, b) => a.localeCompare(b, 'en', { numeric: true });
  const pip = (t, k) => { const st = paperStatus(t.id, k); return `<span class="sk-${k} ${st.got ? 'got' : ''}" title="${PAPERS[k].name}">${icon(PAPERS[k].icon, 18)}${st.text}</span>`; };
  list.innerHTML = [...books].sort((a, b) => order(b[0], a[0])).map(([book, tests]) => `<section class="sheet book">
      <div class="cover">${esc(book)}<img src="${esc(tests[0].url)}cover.jpg" alt=""></div>
      <div><h2>${esc(book)}</h2><div class="tiles">${tests.sort((a, b) => order(a.label, b.label)).map((t) =>
        `<a class="tile ${paper ? 'sk-' + paper : ''}" href="${esc(t.url)}${paper ? '#' + PAPERS[paper].path : ''}"><b>${esc(t.label)}</b><div class="pips">${(paper ? [paper] : Object.keys(PAPERS)).map((k) => pip(t, k)).join('')}</div></a>`).join('')}</div></div>
    </section>`).join('');
  list.querySelectorAll('.cover img').forEach((img) => img.addEventListener('error', () => img.remove()));

  // Newest band for each paper, and the latest attempts, across all tests.
  const log = practiceTests.flatMap((t) => ((practiceState(t.id) || {}).hist || []).map((h) => ({ ...readAttempt(h), t }))).sort((a, b) => b.d - a.d);
  const latest = Object.values(PAPERS).map((p, i) => [p, log.find((h) => h.k === p.name && h.b != null), Object.keys(PAPERS)[i]]).filter((x) => x[1]);
  $('p-latest').classList.toggle('hidden', !latest.length);
  $('p-latest').innerHTML = latest.map(([p, h, k]) => `<div class="sk-${k}">${icon(p.icon, 24)}<p><b>${bandText(h.b)}</b><span>Latest ${p.name} band</span></p></div>`).join('');
  $('p-log').innerHTML = log.length ? `<section class="sheet"><h2>Your recent results</h2><div class="scroll"><table class="log"><tr><th>Date</th><th>Test</th><th>Paper</th><th>Result</th><th>Time</th></tr>${log.slice(0, 10).map((h) =>
    `<tr><td>${esc(new Date(h.d).toLocaleDateString())}</td><td><a href="${esc(h.t.url)}">${esc(h.t.title)}</a></td><td>${esc(h.k)}</td><td>${esc(h.r)}</td><td>${esc(h.m)} min</td></tr>`).join('')}</table></div></section>` : '';
}
$('p-chips').addEventListener('click', (e) => { const b = e.target.closest('[data-paper]'); if (b) { paper = b.dataset.paper; drawPractice(); } });

fetch('/api/practice').then((r) => r.json()).then(({ tests }) => { practiceTests = tests; drawPractice(); });
showTab();
