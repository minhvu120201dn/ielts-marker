const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const lastWriting = { task1: null, task2: null };

// ---------- tabs & status ----------
document.querySelectorAll('.tab').forEach((t) =>
  t.addEventListener('click', () => {
    document.querySelectorAll('.tab, .panel').forEach((el) => el.classList.remove('active'));
    t.classList.add('active');
    $(t.dataset.tab).classList.add('active');
  })
);
fetch('/api/status').then((r) => r.json()).then((s) => {
  const el = $('status');
  el.textContent = s.mock
    ? 'Demo mode: no model configured on the server, so scores are random placeholders.'
    : `Decision model: ${s.decisionModel} · Transcription: ${s.transcribeModel || 'not set up'}${s.feedbackModel ? ' · Feedback: ' + s.feedbackModel : ''}`;
  if (s.mock) el.classList.add('mock');
});

async function postJSON(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

// ---------- tiny Markdown renderer for feedback ----------
function md(text) {
  const lines = esc(text).split('\n');
  let html = '', inList = false;
  for (const line of lines) {
    const li = line.match(/^\s*[-*]\s+(.*)/) || line.match(/^\s*\d+\.\s+(.*)/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${inline(li[1])}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    const h = line.match(/^(#{1,4})\s+(.*)/);
    if (h) html += `<h${h[1].length + 2}>${inline(h[2])}</h${h[1].length + 2}>`;
    else if (line.trim()) html += `<p>${inline(line)}</p>`;
  }
  return html + (inList ? '</ul>' : '');
}
const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/-&gt;/g, '→');

// ---------- result rendering ----------
function renderResult(el, r, label) {
  const cards = r.criteria.map((c) => {
    if (c.refused) return `<div class="card"><h3>${esc(c.name)}</h3><div class="band">–</div><div class="desc">Model declined: ${esc(c.reason)}</div></div>`;
    const tags = [
      c.borderline ? '<span class="tag">borderline</span>' : '',
      c.lowReliability && !c.overridden ? '<span class="tag">text-only estimate</span>' : '',
      c.overridden ? '<span class="tag">human rating</span>' : '',
    ].join('');
    const conf = c.confidence != null ? `<div class="bar" title="model confidence ${Math.round(c.confidence * 100)}%"><i style="width:${c.confidence * 100}%"></i></div>` : '';
    return `<div class="card"><h3>${esc(c.name)}${tags}</h3>
      <div class="band">${c.band}</div>
      ${c.overridden ? '' : `<div class="raw">decision score ${c.raw}${c.confidence != null ? ` · confidence ${Math.round(c.confidence * 100)}%` : ''}</div>${conf}`}
      <div class="desc">${esc(c.descriptor || '')}</div></div>`;
  }).join('');
  const checks = r.checks.map((c) => {
    if (c.probability == null) return '';
    const word = c.probability >= 0.65 ? 'Yes' : c.probability <= 0.35 ? 'No' : 'Unclear';
    const good = c.negative ? word === 'No' : word === 'Yes';
    const cls = word === 'Unclear' ? 'maybe' : good ? 'yes' : 'no';
    return `<li><span class="${cls}">${word}</span> <span class="muted">(${c.criterion}, ${Math.round(c.probability * 100)}%)</span> ${esc(c.text)}</li>`;
  }).join('');
  el.innerHTML = `<div class="result">
    <div class="overall"><span class="num">${r.overall ?? '–'}</span><span>${esc(label)}${r.wordCount != null ? ` · ${r.wordCount} words` : ''}</span></div>
    <div class="cards">${cards}</div>
    ${checks ? `<div class="checks"><b>Descriptor checks</b><ul>${checks}</ul></div>` : ''}
    ${r.feedback ? `<div class="feedback">${md(r.feedback)}</div>` : ''}
  </div>`;
}

function busy(btn, on, text) {
  btn.disabled = on;
  if (on) { btn.dataset.label = btn.textContent; btn.textContent = text; } else if (btn.dataset.label) btn.textContent = btn.dataset.label;
}

// ---------- writing ----------
const wTask = $('w-task'), wResp = $('w-response');
const countWords = (t) => (t.trim().match(/[A-Za-z0-9À-ɏ]+(?:['’-][A-Za-z0-9À-ɏ]+)*/g) || []).length;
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

function roundIelts(x) { const w = Math.floor(x), f = x - w; return f < 0.25 ? w : f < 0.75 ? w + 0.5 : w + 1; }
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

// ---------- listening & reading practice tests ----------
fetch('/api/practice').then((r) => r.json()).then(({ tests }) => {
  const el = $('p-list');
  el.innerHTML = tests.length
    ? tests.map((t) => `<a class="test" href="${esc(t.url)}" target="_blank" rel="noopener"><b>${esc(t.title)}</b><span>${esc(t.id)} · Listening · Reading · Writing</span></a>`).join('')
    : '<p class="muted">No practice tests installed. Put each test in its own folder inside <code>practice/</code> (each with an index.html), then reload.</p>';
});
