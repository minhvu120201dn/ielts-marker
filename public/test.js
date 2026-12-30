// Practice test engine. A test page defines `TEST` (passages, questions, answer key, audio paths), then loads
// common.js and this file. Answers, highlights and notes are saved in this browser under "ielts-" + TEST.id.
{
const T = TEST, KEY = 'ielts-' + T.id, SITE = !document.body.hasAttribute('data-standalone');
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const make = (tag, props) => document.body.appendChild(Object.assign(document.createElement(tag), props));
const app = make('div', { id: 'app' }), pad = make('aside', { id: 'pad', hidden: true }), pop = make('div', { id: 'pop' }), dlg = make('dialog', { id: 'dlg' });
const [BOOK, LABEL] = [T.name.replace(/, [^,]*$/, ''), T.name.split(', ').pop()];

/* ---------- state ---------- */
// L, R and W are the three papers. `a` answers, `hl` highlights, `pad` free notes, `part` the part on screen.
const fresh = {
  L: () => ({ a: {}, flag: {}, hl: {}, pad: '', part: 0, ap: 0, at: 0, phase: 'play', wait: 0, used: 0, started: false, done: false }),
  R: () => ({ a: {}, flag: {}, hl: {}, pad: '', part: 0, left: 3600, used: 0, started: false, done: false }),
  W: () => ({ t: ['', ''], hl: {}, pad: '', marks: [], task: 0, left: 3600, used: 0, started: false, done: false }),
};
const VIEW = { listening: 'L', reading: 'R', writing: 'W' }, RESULT = { L: 'lresult', R: 'rresult', W: 'wresult' };
let S = { view: 'home', timed: true, size: 1, colour: 'std', split: 50, vol: 0.8, marker: false, padOpen: false, full: null, L: fresh.L(), R: fresh.R(), W: fresh.W(), hist: [] };
let K = 'R', tab = 0, last = Date.now(), at = null; // paper on screen, phone tab, clock tick, question in focus
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private window */ } };

/* ---------- scoring ---------- */
const PAPER = { R: { parts: T.passages, key: T.key, either: T.either || [], show: T.show }, L: T.listening }, now = () => PAPER[K];
const LETTERS = 'ABCDEFGHIJKLMNOP', words = (t) => (t.match(/\S*[\p{L}\p{N}]\S*/gu) || []).length;
const range = (g) => Array.from({ length: g.q[1] - g.q[0] + 1 }, (_, i) => g.q[0] + i);
const qs = (p) => p.groups.flatMap(range), all = () => now().parts.flatMap(qs);
const norm = (s) => String(s || '').toLowerCase().replace(/[’‘`]/g, "'").replace(/[£$€;:!?"]/g, '').replace(/(\d),(?=\d{3}\b)/g, '$1').replace(/[.,](?!\d)/g, '').replace(/[-–\s]+/g, ' ').trim();
const either = (n) => now().either.find((e) => e.includes(n)); // questions whose answers can be in any order
function right(n) {
  const a = norm(S[K].a[n]), P = now(), e = either(n);
  if (!a) return false;
  if (!e) return P.key[n].some((k) => norm(k) === a);
  return e.some((m) => P.key[m].some((k) => norm(k) === a)) && !e.some((m) => m < n && norm(S[K].a[m]) === a);
}
function keyText(n) {
  const P = now(), e = either(n);
  return e ? e.map((m) => P.key[m][0]).join(' and ') + ' (any order)' : P.show?.[n] || P.key[n].join(' / ');
}
const score = (l) => l.filter(right).length;
const BANDS = {
  L: [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5]],
  R: [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5]],
};
const band = (s) => BANDS[K].find((b) => s >= b[0])?.[1] ?? null;
const mins = (s) => Math.max(1, Math.round(s / 60)), took = (s) => `${mins(s)} minute${mins(s) > 1 ? 's' : ''}`, mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const lastTry = (k) => S.hist.filter((h) => h.k === PAPERS[k].name).map(readAttempt).pop();

/* ---------- pages outside the exam ---------- */
function ask(title, body, yes, fn, no = 'Keep working') {
  dlg.className = 'sk-' + K;
  dlg.innerHTML = `<h2>${title}</h2><p>${body}</p><div class="acts"><button class="btn main" id="dy">${yes}</button><button class="btn" id="dn">${no}</button></div>`;
  $('#dy').onclick = () => { dlg.close(); fn(); };
  $('#dn').onclick = () => dlg.close();
  dlg.showModal();
}
function go(v) { S.view = v; tab = 0; at = null; last = Date.now(); save(); render(); scrollTo(0, 0); }
function page(k, crumb, html) {
  const path = crumb ? `<a href="#" data-home>${esc(T.name)}</a><span>/</span><span>${crumb}</span>` : `<span>${esc(T.name)}</span>`;
  app.innerHTML = `${SITE ? `<header class="site">${siteHeader('practice')}</header>` : ''}<main class="wrap page ${k ? 'sk-' + k : ''}">
    <nav class="crumbs" aria-label="Where you are">${SITE ? '<a href="/#practice">Practice tests</a><span>/</span>' : ''}${path}</nav>${html}</main>`;
  $$('[data-home]').forEach((b) => b.onclick = (e) => { e.preventDefault(); go('home'); });
  $('.cover img')?.addEventListener('error', (e) => e.target.remove());
}

function home() {
  const tile = (k) => {
    const o = S[k], p = PAPERS[k], h = lastTry(k);
    let st = '', acts = [['new', 'Take test', 1]];
    if (o.started && !o.done) {
      st = 'In progress';
      acts = [['go', 'Continue', 1], ['new', 'Start again']];
    } else if (o.done) {
      if (S.full != null) st = 'Finished'; // scores stay hidden until the full test ends
      else if (k === 'W') st = h?.b != null ? `<div><b>Band ${bandText(h.b)}</b></div>` : `<div>${o.t.map((t, i) => `Task ${i + 1}: ${words(t)} words`).join('<br>')}</div>`;
      else st = `<div><b>Band ${bandText(h?.b)}</b>${h?.s ?? '–'} of 40 correct</div>`;
      acts = [['res', 'See result', 1], ['new', 'Take it again']];
    }
    if (S.full != null) acts = []; // the Full test bar leads the way
    return `<div class="skill sk-${k}"><span class="disc">${icon(p.icon, 26)}</span><h3>${p.name}</h3><p>${p.about}</p><div class="st">${st}</div>${acts.map(([d, t, main]) => `<button class="${main ? 'btn main' : 'link'}" data-${d}="${k}">${t}</button>`).join('')}</div>`;
  };
  const f = S.full, live = f != null;
  page('', '', `<div class="thead"><div class="cover">${esc(BOOK)}<img src="cover.jpg" alt=""></div><div><h1>${esc(LABEL)}</h1><p>${esc(BOOK)}</p><div class="sibs"></div></div></div>
    <section class="sheet"><h2>Choose a paper</h2><div class="skills">${['L', 'R', 'W'].map(tile).join('')}</div>
      <div class="full"><h3>${icon('layers', 24)}Full test</h3><div>${live ? `${f} of 3 papers finished<div class="bar"><i style="width:${f / 3 * 100}%"></i></div>` : 'Listening, Reading and Writing back to back under exam conditions, about 2 hours 30 minutes. Scores appear at the end.'}</div>
        <div><button class="btn main" id="ft">${live ? 'Continue' : 'Start'}</button>${live ? '<button class="link" id="fx" style="margin-left:14px">Stop</button>' : ''}</div></div></section>
    ${S.hist.length ? `<section class="sheet"><h2>Your attempts</h2><div class="scroll"><table class="log"><tr><th>Date</th><th>Paper</th><th>Result</th><th>Time</th></tr>${S.hist.map((h) => `<tr><td>${esc(new Date(h.d).toLocaleDateString())}</td><td>${esc(h.k)}</td><td>${esc(h.r)}</td><td>${esc(h.m)} min</td></tr>`).reverse().join('')}</table></div></section>` : ''}`);
  $$('[data-go]').forEach((b) => b.onclick = () => resume(b.dataset.go));
  $$('[data-new]').forEach((b) => b.onclick = () => launch(b.dataset.new));
  $$('[data-res]').forEach((b) => b.onclick = () => go(RESULT[b.dataset.res]));
  $('#ft').onclick = () => {
    if (!live) return launch('L', 'Full test: Listening first', true);
    const k = 'LRW'[f];
    return S[k].started && !S[k].done ? resume(k) : launch(k);
  };
  if (live) $('#fx').onclick = () => { S.full = null; save(); home(); };
  if (SITE) fetch('/api/practice').then((r) => r.json()).then(({ tests }) => {
    const box = $('.sibs'), mine = tests.filter((t) => t.title.startsWith(BOOK + ', '));
    if (box && mine.length > 1) box.innerHTML = mine.map((t) => `<a class="btn ${t.title === T.name ? 'main' : ''}" href="${esc(t.url)}">${esc(t.title.slice(BOOK.length + 2))}</a>`).join('');
  }).catch(() => {});
}

/* ---------- starting a paper ---------- */
const dirty = (k) => { const o = S[k]; return o.pad || Object.values(o.hl).some((h) => h.length) || (k === 'W' ? o.t.some((x) => x.trim()) : Object.values(o.a).some(Boolean)); };
const volume = () => `<label class="vol">${icon('volume-2')}<input type="range" id="vo" min="0" max="1" step=".05" value="${S.vol}" aria-label="Volume"></label>`;
const wireVolume = () => { $('#vo').oninput = (e) => { S.vol = +e.target.value; au.volume = S.vol; save(); }; };
const RULES = {
  L: ['The recording plays once and moves through all four parts by itself, with two minutes to check at the end.', 'Pause, go back and change the speed. No time limit.'],
  R: ['60 minutes for all three passages. It is marked when you submit or when time runs out.', 'No time limit. The clock only counts how long you take.'],
  W: ['60 minutes for both tasks, with a live word count and no spell check, as in the exam.', 'No time limit. The clock only counts how long you take.'],
};
function launch(k, title, full) {
  const exam = full || S.full != null, p = PAPERS[k];
  dlg.className = 'sk-' + k;
  dlg.innerHTML = `<h2><span class="disc">${icon(p.icon, 26)}</span>${title || p.name}</h2><p>${esc(T.name)}. ${p.about}.</p>
    ${exam ? `<p style="margin-top:10px">${RULES[k][0]}</p>` : `<div class="modes">${['Exam mode', 'Practice mode'].map((t, i) => `<label><b><input type="radio" name="mode" value="${i ? '' : 1}" ${S.timed === !i ? 'checked' : ''}>${t}</b>${RULES[k][i]}</label>`).join('')}</div>`}
    ${k === 'L' ? volume() : ''}${dirty(k) ? '<p style="margin-top:14px" class="bad">Starting clears the answers, highlights and notes from your last attempt at this paper.</p>' : ''}
    <div class="acts"><button class="btn main" id="dy">Start ${p.name}</button><button class="btn" id="dn">Cancel</button></div>`;
  if (k === 'L') wireVolume();
  $('#dn').onclick = () => dlg.close();
  const y = $('#dy');
  y.onclick = async () => {
    if (!exam) S.timed = !!$('[name=mode]:checked').value;
    if (k === 'L' && (exam || S.timed)) { y.disabled = true; await fetchPart(0, (n) => { y.textContent = `Loading audio, ${(n / 1e6).toFixed(1)} MB`; }); }
    if (full) { S.full = 0; for (const x of 'LRW') S[x] = fresh[x](); }
    S[k] = { ...fresh[k](), started: true, timed: exam || S.timed };
    dlg.close();
    enter(k);
  };
  dlg.showModal();
}
function enter(k) {
  const L = S.L;
  if (matchMedia('(max-width:860px)').matches) S.padOpen = false; // it would cover the test
  if (k === 'L' && L.timed) L.part = L.ap;
  go(Object.keys(VIEW).find((v) => VIEW[v] === k));
  if (k === 'L' && L.timed && L.phase === 'play') cue(L.ap, L.at, true);
}
function resume(k) {
  if (k !== 'L' || !S.L.timed) return enter(k);
  dlg.className = 'sk-L'; // the browser only plays sound after a click
  dlg.innerHTML = `<h2>Carry on listening?</h2><p>The recording continues from Part ${S.L.ap + 1}, where you left it.</p>${volume()}<div class="acts"><button class="btn main" id="dy">Continue</button><button class="btn" id="dn">Cancel</button></div>`;
  wireVolume();
  $('#dn').onclick = () => dlg.close();
  $('#dy').onclick = async () => { $('#dy').disabled = true; await fetchPart(S.L.ap); dlg.close(); enter('L'); };
  dlg.showModal();
}
// After a paper ends: its result, or the next paper of a full test.
function after(k) {
  if (S.full == null) return go(RESULT[k]);
  S.full = S.full < 2 ? S.full + 1 : null;
  go('home');
  if (S.full != null) launch('LRW'[S.full], `Next: ${PAPERS['LRW'[S.full]].name}`);
}

/* ---------- exam screen ---------- */
const toolButton = (id, ic, label, pressed) => `<button class="ib" id="${id}" title="${label}" aria-label="${label}"${pressed == null ? '' : ` aria-pressed="${pressed}"`}>${icon(ic, 21)}</button>`;
function shell(k, o) {
  const done = S[k].done;
  app.innerHTML = `<div class="exam sk-${k} ${S.marker ? 'marking' : ''}"><header class="top">
      <div class="lhs">${toolButton('exit', 'arrow-left', done ? 'Back to the result' : 'Save and exit')}<div class="ttl"><b>${PAPERS[k].name}</b><span>${esc(T.name)}</span></div></div>
      <div id="clock" role="timer">${icon('clock', 22)}<span></span></div>
      <div class="tools">${toolButton('hlb', 'highlighter', 'Highlighter: every selection is marked at once', S.marker)}${toolButton('ntb', 'notebook-pen', 'Notepad', S.padOpen)}${toolButton('fs', 'maximize', 'Full screen')}${toolButton('set', 'a-large-small', 'Text size and colours')}
        ${done ? '' : `${k === 'W' ? '' : `<button class="btn" id="rv">${icon('list-checks', 18)}<span>Review</span></button>`}<button class="btn main" id="end" aria-label="Submit">${icon('send', 18)}<span>Submit</span></button>`}</div></header>
    ${o.bar || ''}${o.left ? `<div id="tabs"><button>${o.tabs[0]}</button><button>${o.tabs[1]}</button></div>` : ''}
    <div class="panes">${o.left ? `<article class="pane" id="L" tabindex="0">${o.left}</article><div id="bar" role="separator" aria-label="Resize the two sides" aria-orientation="vertical" tabindex="0">⋮</div>` : ''}${o.right}</div>
    <div class="foot"><nav class="nav" aria-label="Questions"></nav><div class="steps">${toolButton('prev', 'chevron-left', k === 'W' ? 'Previous task' : 'Previous question')}${toolButton('next', 'chevron-right', k === 'W' ? 'Next task' : 'Next question')}</div></div></div>`;
  $('#exit').onclick = () => { au.pause(); go(done ? RESULT[k] : 'home'); };
  if (!done) { $('#end').onclick = o.end; if (k !== 'W') $('#rv').onclick = review; }
  $('#fs').onclick = () => { (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {}); };
  $('#set').onclick = display;
  $('#ntb').onclick = () => { S.padOpen = !S.padOpen; save(); drawPad(); if (S.padOpen) $('#padt').focus(); };
  $('#hlb').onclick = () => { S.marker = !S.marker; $('#hlb').setAttribute('aria-pressed', S.marker); $('.exam').classList.toggle('marking', S.marker); save(); };
  $('#prev').onclick = () => step(-1);
  $('#next').onclick = () => step(1);
  $$('.map, .shot').forEach((im) => im.onclick = () => { dlg.className = 'big'; dlg.innerHTML = `<img src="${im.src}" alt="${esc(im.alt)}"><div class="acts"><button class="btn" id="dn">Close</button></div>`; $('#dn').onclick = () => dlg.close(); dlg.showModal(); });
  const bar = $('#bar');
  if (bar) {
    const set = (v) => { S.split = Math.min(75, Math.max(25, v)); look(); };
    bar.onpointerdown = (e) => { bar.setPointerCapture(e.pointerId); bar.onpointermove = (m) => { const r = $('.panes').getBoundingClientRect(); set((m.clientX - r.left) / r.width * 100); }; };
    bar.onpointerup = () => { bar.onpointermove = null; save(); };
    bar.onkeydown = (e) => { const d = { ArrowLeft: -3, ArrowRight: 3 }[e.key]; if (d) { set(S.split + d); save(); } };
    $$('#tabs button').forEach((b, i) => b.onclick = () => { tab = i; showTab(); });
    showTab();
  }
  $$('.zone').forEach(paint);
  drawPad(); nav(); clock();
}
const draw = () => ({ reading, listening, writing })[S.view]();
function showTab() { $('.panes').dataset.t = tab; $$('#tabs button').forEach((b, i) => b.setAttribute('aria-pressed', i === tab)); }
function look() {
  const exam = VIEW[S.view];
  document.body.dataset.c = exam ? S.colour : 'std';
  document.body.style.setProperty('--z', S.size);
  document.body.style.setProperty('--w', S.split + '%');
}
function display() {
  const pick = (name, now, list) => list.map(([v, t]) => `<label class="ck"><input type="radio" name="${name}" value="${v}" ${now == v ? 'checked' : ''}>${t}</label>`).join('');
  dlg.className = 'sk-' + K;
  dlg.innerHTML = `<h2>Text size and colours</h2><div class="modes"><div>${pick('sz', S.size, [[0.9, 'Small'], [1, 'Standard'], [1.2, 'Large'], [1.45, 'Extra large']])}</div><div>${pick('co', S.colour, [['std', 'Standard'], ['dark', 'White on black'], ['yellow', 'Yellow on black']])}</div></div><div class="acts"><button class="btn main" id="dn">Done</button></div>`;
  $$('input', dlg).forEach((i) => i.onchange = () => { if (i.name === 'sz') S.size = +i.value; else S.colour = i.value; look(); save(); });
  $('#dn').onclick = () => dlg.close();
  dlg.showModal();
}
function review() {
  const o = S[K], l = all(), left = l.filter((n) => !o.a[n]).length, fl = l.filter((n) => o.flag[n]).length;
  dlg.className = 'sk-' + K;
  dlg.innerHTML = `<h2>Review your answers</h2><p>${left ? `${left} of 40 still blank` : 'All 40 answered'}${fl ? `, ${fl} flagged` : ''}. Pick a question to go to it.</p><div class="grid40">${l.map((n) => `<button data-n="${n}"><span class="bdg ${o.a[n] ? 'set' : ''}">${n}</span><span class="v">${esc(o.a[n]) || '–'}</span>${o.flag[n] ? `<span class="fl">${icon('bookmark', 16)}</span>` : ''}</button>`).join('')}</div><div class="acts"><button class="btn main" id="dn">Keep working</button></div>`;
  $('#dn').onclick = () => dlg.close();
  $('.grid40').onclick = (e) => { const b = e.target.closest('[data-n]'); if (b) { dlg.close(); jump(+b.dataset.n); } };
  dlg.showModal();
}

/* ---------- questions ---------- */
const off = () => (S[K].done ? 'disabled' : '');
const mark = (n) => (S[K].done ? (right(n) ? 'good' : 'bad') : '');
const num = (n, t = n) => `<span class="bdg ${mark(n)}">${t}</span>`;
const verdict = (n) => (S[K].done ? `<span class="res ${right(n) ? 'ok' : 'bad'}">${right(n) ? icon('check', 18) : 'Answer: ' + esc(keyText(n))}</span>` : '');
const flagB = (n) => (S[K].done ? '' : `<button class="ib flagb" data-flag="${n}" aria-pressed="${!!S[K].flag[n]}" title="Flag for review" aria-label="Flag question ${n} for review">${icon('bookmark', 19)}</button>`);
// [[7]] in a group's HTML becomes answer box 7. [[7£]] puts a pound sign before the box.
const gap = (html, f) => html.replace(/\[\[(\d+)(£?)\]\]( (?=[.,)]))?/g, (_, n, c) => `<span class="gap" id="q${n}"><span>${num(+n)}${c}${f(+n)}</span>${verdict(+n)}</span>`);
const optBox = (g, names) => `<div class="box">${g.boxTitle ? `<h4>${g.boxTitle}</h4>` : ''}<div class="${g.wide === false ? 'words' : 'opts'}">${g.opts.map((o, i) => (g.wide === false ? `<span><b>${names[i]}</b>&ensp;${o}</span>` : `<b>${names[i]}</b><span>${o}</span>`)).join('')}</div></div>`;
function group(g) {
  const A = S[K].a, names = [...(g.letters || LETTERS)];
  const pick = (type, key, v, t) => `<label class="op"><input type="${type}" ${key} value="${v}" ${off()}><span>${t}</span></label>`;
  const radio = (n, v, t) => pick('radio', `name="r${n}" data-q="${n}" ${A[n] === v ? 'checked' : ''}`, v, t);
  const select = (n, list) => `<select data-q="${n}" aria-label="Question ${n}" ${off()}><option value=""></option>${list.map(([v, t]) => `<option value="${v}" ${A[n] === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const wrap = (n, t, x) => `<div class="q" id="q${n}"><div class="stem">${num(n)}<div class="tx">${t}${verdict(n)}</div>${flagB(n)}</div>${x}</div>`;
  let b = '';
  if (g.type === 'gap') b = gap(g.html, (n) => `<input type="text" data-q="${n}" aria-label="Question ${n}" value="${esc(A[n])}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" ${off()}>`);
  if (g.type === 'list') { // gaps filled from a lettered list
    const box = optBox({ wide: false, ...g }, names), t = gap(g.html, (n) => select(n, g.opts.map((o, i) => [names[i], `${names[i]}  ${o}`])));
    b = g.first ? box + t : t + box;
  }
  if (g.type === 'tfn') b = `<div class="def">${g.opts.map((o) => `<b>${o[0]}</b><i>${o[1]}</i>`).join('')}</div>${g.items.map((t, i) => wrap(g.q[0] + i, t, `<div class="ops in">${g.opts.map((o) => radio(g.q[0] + i, o[0], o[0])).join('')}</div>`)).join('')}`;
  if (g.type === 'mc') b = (g.title ? `<h4>${g.title}</h4>` : '') + g.items.map(([t, o], i) => wrap(g.q[0] + i, t, `<div class="ops">${o.map((x, j) => radio(g.q[0] + i, LETTERS[j], `<b>${LETTERS[j]}</b>&ensp;${x}`)).join('')}</div>`)).join('');
  if (g.type === 'match') { // items matched to letters, with an optional map or list of options
    const items = g.items.map((t, i) => { const n = g.q[0] + i; return `<div class="q" id="q${n}"><div class="pick">${num(n)}<div class="tx">${t}${verdict(n)}</div>${select(n, (g.opts ? names.slice(0, g.opts.length) : names).map((l) => [l, l]))}${flagB(n)}</div></div>`; }).join('');
    const title = g.itemTitle ? `<h4>${g.itemTitle}</h4>` : '';
    b = g.img ? `<h4>${g.title || ''}</h4><div class="mapq"><img class="map" src="${g.img}" alt="${esc(g.alt)}"><div>${items}</div></div>` : (g.last ? '' : g.opts ? optBox(g, names) : '') + title + items + (g.last && g.opts ? optBox(g, names) : '');
  } else if (g.img) b = `<img class="map" src="${g.img}" alt="${esc(g.alt)}">${b}`;
  if (g.type === 'multi') { // choose two (or more) letters
    const r = range(g), v = r.map((n) => A[n]), done = S[K].done;
    b = `<div class="q" id="q${r[0]}"><div class="stem"><span class="bdg ${done ? (r.every(right) ? 'good' : 'bad') : ''}">${r[0]}–${r.at(-1)}</span><div class="tx">${g.stem}${done ? `<span class="res ${r.every(right) ? 'ok' : 'bad'}">${score(r)} of ${r.length} correct. Answer: ${esc(keyText(r[0]))}</span>` : ''}</div>${flagB(r[0])}</div><div class="ops">${g.opts.map((x, j) => pick('checkbox', `data-m="${r}" ${v.includes(LETTERS[j]) ? 'checked' : ''}`, LETTERS[j], `<b>${LETTERS[j]}</b>&ensp;${x}`)).join('')}</div></div>`;
  }
  return `<section class="grp"><h2>${g.q[0] === g.q[1] ? `Question ${g.q[0]}` : `Questions ${g.q[0]}–${g.q[1]}`}</h2>${g.ins.map((i) => `<p class="ins">${i}</p>`).join('')}${b}</section>`;
}
const questions = (i, p, solo) => `<div class="pane" id="Rr"><div class="zone ${solo ? 'solo' : ''}" data-z="q${i}">${p.groups.map(group).join('')}</div></div>`;
function wireQ() {
  const o = S[K], r = $('#Rr');
  r.oninput = (e) => {
    const t = e.target;
    if (t.dataset.q) o.a[t.dataset.q] = t.value;
    else if (t.dataset.m) {
      const ns = t.dataset.m.split(','), c = $$(`[data-m="${t.dataset.m}"]:checked`, r);
      if (c.length > ns.length) { t.checked = false; return; }
      ns.forEach((n, i) => { o.a[n] = c[i]?.value || ''; });
    }
    save(); nav();
  };
  r.onclick = (e) => { const f = e.target.closest('[data-flag]'); if (f) { const n = f.dataset.flag; o.flag[n] = !o.flag[n]; f.setAttribute('aria-pressed', o.flag[n]); save(); nav(); } };
  r.onfocusin = (e) => { const n = +(e.target.dataset.q || e.target.dataset.m?.split(',')[0]); if (n && n !== at) { at = n; nav(); } };
}
const spot = (n) => { for (let m = n; m > n - 4; m--) { const q = $('#q' + m); if (q) return q; } return null; };
function focusQ(n) {
  tab = 1; if ($('#tabs')) showTab();
  at = n; nav();
  const q = spot(n);
  q?.scrollIntoView({ block: 'center' });
  $(`.lines u[data-n="${n}"]`)?.scrollIntoView({ block: 'center' });
  if (!matchMedia('(pointer:coarse)').matches) ($('input:checked, select', q) || $('input', q))?.focus({ preventScroll: true });
}
function jump(n) {
  const i = now().parts.findIndex((p) => qs(p).includes(n));
  if (i !== S[K].part) { S[K].part = i; save(); draw(); }
  focusQ(n);
}
function step(d) {
  if (K === 'W') { S.W.task = Math.min(1, Math.max(0, S.W.task + d)); save(); return writing(); }
  const l = all(), here = qs(now().parts[S[K].part]), i = at == null ? l.indexOf(here[0]) + (d > 0 ? 0 : -1) : l.indexOf(at) + d;
  return l[i] && jump(l[i]);
}
function nav() {
  const o = S[K], el = $('.nav'), x = el.scrollLeft;
  if (K === 'W') {
    el.innerHTML = T.writing.map((w, i) => `<div class="pt ${i === o.task ? 'cur' : ''}"><button data-p="${i}"><b>Task ${i + 1}</b><span>${words(o.t[i])} of ${w.min} words</span></button></div>`).join('');
    el.onclick = (e) => { const b = e.target.closest('[data-p]'); if (b && +b.dataset.p !== o.task) { o.task = +b.dataset.p; tab = 0; save(); writing(); } };
    return;
  }
  el.innerHTML = now().parts.map((p, i) => {
    const l = qs(p), cur = i === o.part;
    return `<div class="pt ${cur ? 'cur' : ''}"><button data-p="${i}"><b>Part ${i + 1}</b>${cur ? '' : `<span>${o.done ? `${score(l)} of ${l.length}<em> correct</em>` : `${l.filter((n) => o.a[n]).length} of ${l.length}<em> questions</em>`}</span>`}</button>${cur ? `<div class="qns">${l.map((n) =>
      `<button class="qn ${o.done ? mark(n) : o.a[n] ? 'done' : ''} ${o.flag[n] && !o.done ? 'flag' : ''} ${n === at ? 'at' : ''}" data-n="${n}" aria-label="Question ${n}${o.a[n] ? ', answered' : ''}${o.flag[n] ? ', flagged' : ''}">${n}</button>`).join('')}</div>` : ''}</div>`;
  }).join('');
  el.scrollLeft = x;
  el.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.n) focusQ(+b.dataset.n);
    else if (+b.dataset.p !== o.part) { o.part = +b.dataset.p; tab = 0; at = null; save(); draw(); }
  };
}

/* ---------- highlights and notes ---------- */
// S[paper].hl[zone] is a list of [start, end, note, text]. Offsets count the characters of the zone's own text, so they
// stay right whatever else changes on the page. Zones: "0" passage 1, "q0" questions of part 1, "t0" writing task 1, "s0" script of part 1.
const NOT_TEXT = 'select, button, textarea, .res, .bdg';
function textNodes(z) {
  const w = document.createTreeWalker(z, NodeFilter.SHOW_TEXT, (n) => (n.parentElement.closest(NOT_TEXT) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT)), out = [];
  for (let o = 0; w.nextNode(); o += w.currentNode.length) out.push([w.currentNode, o]);
  return out;
}
function paint(z) {
  $$('mark', z).forEach((m) => m.replaceWith(...m.childNodes));
  z.normalize();
  const hs = S[K].hl[z.dataset.z] || [];
  if (!hs.length) return;
  for (const [node, o] of textNodes(z)) {
    const cuts = hs.map(([a, b], i) => [Math.max(0, a - o), Math.min(node.length, b - o), i]).filter(([a, b]) => a < b).sort((x, y) => y[0] - x[0]);
    for (const [a, b, i] of cuts) {
      if (!node.data.slice(a, b).trim()) continue;
      const r = document.createRange(), m = document.createElement('mark');
      r.setStart(node, a); r.setEnd(node, b);
      m.dataset.i = i;
      if (hs[i][2]) { m.className = 'n'; m.title = hs[i][2]; }
      r.surroundContents(m);
    }
  }
}
// Turns the browser's selection into { z, a, b } inside one zone, without spaces at either end.
function picked() {
  const s = getSelection();
  if (s.isCollapsed || !s.rangeCount) return null;
  const r = s.getRangeAt(0), of = (n) => (n.nodeType === 1 ? n : n.parentElement)?.closest('.zone'), z = of(r.startContainer) || of(r.endContainer);
  if (!z) return null;
  const list = textNodes(z), text = list.map(([n]) => n.data).join('');
  let a = Infinity, b = -1;
  for (const [n, o] of list) {
    if (!r.intersectsNode(n)) continue;
    const x = n === r.startContainer ? r.startOffset : 0, y = n === r.endContainer ? r.endOffset : n.length;
    if (x < y) { a = Math.min(a, o + x); b = Math.max(b, o + y); }
  }
  while (a < b && /\s/.test(text[a])) a++;
  while (b > a && /\s/.test(text[b - 1])) b--;
  return a < b ? { z: z.dataset.z, a, b, text: text.slice(a, b).replace(/\s+/g, ' '), rect: r.getBoundingClientRect() } : null;
}
const zone = (z) => $(`.zone[data-z="${z}"]`);
function addMark(p) {
  let n = [p.a, p.b, '', p.text];
  const rest = (S[K].hl[p.z] || []).filter((h) => {
    if (h[1] < n[0] || h[0] > n[1]) return true;
    n = [Math.min(h[0], n[0]), Math.max(h[1], n[1]), h[2] || n[2], '']; // joins what it touches and keeps its note
    return false;
  });
  n[3] = textNodes(zone(p.z)).map(([t]) => t.data).join('').slice(n[0], n[1]).replace(/\s+/g, ' ').slice(0, 200);
  S[K].hl[p.z] = [...rest, n].sort((x, y) => x[0] - y[0]);
  refresh(p.z);
  return n;
}
function refresh(z) { save(); if (zone(z)) paint(zone(z)); drawPad(); }
const dropMark = (z, h) => { S[K].hl[z] = S[K].hl[z].filter((x) => x !== h); refresh(z); };

let sel = null, editing = false; // sel: what the popup acts on
function place(rect) {
  pop.style.display = 'block';
  const w = pop.offsetWidth, h = pop.offsetHeight, touch = matchMedia('(pointer:coarse)').matches;
  const above = rect.top - h - 10, below = rect.bottom + (touch ? 26 : 10);
  pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, rect.left + rect.width / 2 - w / 2)) + 'px';
  pop.style.top = Math.max(8, Math.min(innerHeight - h - 8, touch || above < 64 ? below : above)) + 'px';
}
function openPop(p) {
  sel = p; editing = false;
  pop.innerHTML = `${p.h?.[2] ? `<p>${esc(p.h[2])}</p>` : ''}${p.h ? '' : `<button data-do="mark">${icon('highlighter', 18)}Highlight</button>`}<button data-do="note">${icon('sticky-note', 18)}${p.h?.[2] ? 'Edit note' : 'Note'}</button>${p.h ? `<button data-do="drop">${icon('trash-2', 18)}Remove</button>` : ''}`;
  place(p.rect);
}
function editNote() {
  if (!sel.h) { sel.h = addMark(sel); sel.isNew = true; getSelection().removeAllRanges(); }
  editing = true;
  pop.innerHTML = `<textarea id="pnote" rows="3" placeholder="Your note. Enter saves it." aria-label="Your note"></textarea><button data-do="save">${icon('check', 18)}Save</button><button data-do="cancel">Cancel</button>`;
  $('#pnote').value = sel.h[2] || '';
  $('#pnote').onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); closePop(true); } if (e.key === 'Escape') closePop(false); };
  place(sel.rect);
  $('#pnote').focus();
}
function closePop(keep) {
  if (editing) {
    editing = false;
    const v = $('#pnote').value.trim();
    if (keep) sel.h[2] = v;
    else if (sel.isNew) S[K].hl[sel.z] = S[K].hl[sel.z].filter((x) => x !== sel.h);
    refresh(sel.z);
  }
  pop.style.display = 'none'; sel = null;
}
pop.onclick = (e) => {
  const d = e.target.closest('[data-do]')?.dataset.do;
  if (d === 'mark') { addMark(sel); getSelection().removeAllRanges(); closePop(); }
  if (d === 'note') editNote();
  if (d === 'drop') { dropMark(sel.z, sel.h); closePop(); }
  if (d === 'save') closePop(true);
  if (d === 'cancel') closePop(false);
};
function onSelect(target) {
  if (!VIEW[S.view] || editing || dlg.open) return;
  const p = picked();
  if (p) {
    if (!S.marker) return openPop(p);
    addMark(p);
    return getSelection().removeAllRanges();
  }
  const m = target?.closest?.('.zone mark');
  if (m) { const z = m.closest('.zone').dataset.z; openPop({ z, h: S[K].hl[z][+m.dataset.i], rect: m.getBoundingClientRect() }); }
  return undefined;
}
let down = null, moved = false, before = null, wait = 0;
document.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; moved = false; if (sel && !pop.contains(e.target)) closePop(true); }, true);
document.addEventListener('pointerup', (e) => {
  moved = !!down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 4;
  if (!pop.contains(e.target) && e.pointerType !== 'touch') setTimeout(() => onSelect(e.target), 0);
}, true);
document.addEventListener('selectionchange', () => { if (matchMedia('(pointer:coarse)').matches) { clearTimeout(wait); wait = setTimeout(() => { if (picked()) onSelect(); }, 400); } });
// Selecting text inside an answer option must not choose that answer.
app.addEventListener('click', (e) => {
  if (moved && !getSelection().isCollapsed && e.target.closest('.op')) e.preventDefault();
  else if (e.pointerType === 'touch' && e.target.closest('.zone mark')) onSelect(e.target);
}, true);
app.addEventListener('mousedown', (e) => { if (e.detail === 1 && e.target.closest('.op')) before = { ...S[K].a }; }, true);
app.addEventListener('dblclick', (e) => {
  if (!S.marker || !before || S[K].done || !e.target.closest('.op')) return;
  S[K].a = { ...before };
  $$('#Rr .op input').forEach((i) => { const ns = (i.dataset.m || i.dataset.q).split(','); i.checked = ns.some((n) => S[K].a[n] === i.value); });
  save(); nav();
});

/* ---------- notepad ---------- */
const partOf = (z) => +z.replace(/\D/g, ''), partName = (z) => `${K === 'W' ? 'Task' : 'Part'} ${partOf(z) + 1}${z[0] === 'q' && K === 'R' ? ' questions' : ''}`;
const noteList = () => Object.entries(S[K].hl).flatMap(([z, hs]) => hs.filter((h) => h[2]).map((h) => ({ z, h }))).sort((x, y) => partOf(x.z) - partOf(y.z) || x.z.localeCompare(y.z) || x.h[0] - y.h[0]);
pad.innerHTML = `<header><h2>Notepad</h2><button class="ib" id="padq" aria-label="Close the notepad">${icon('x')}</button></header><textarea id="padt" aria-label="Notepad" placeholder="Write anything you want to remember."></textarea><h3>Notes on the text</h3><ul id="padl"></ul><footer><button class="btn" id="padc">${icon('copy', 17)}<span>Copy notes</span></button><button class="btn" id="padx">${icon('trash-2', 17)}<span>Clear highlights</span></button></footer>`;
function drawPad() {
  const open = !!VIEW[S.view] && S.padOpen, list = VIEW[S.view] ? noteList() : [], b = $('#ntb');
  pad.hidden = !open;
  $('.exam')?.classList.toggle('padded', open);
  if (b) { b.setAttribute('aria-pressed', open); b.innerHTML = icon('notebook-pen', 21) + (list.length ? `<i>${list.length}</i>` : ''); }
  if (!open) return;
  pad.className = 'sk-' + K;
  if ($('#padt').value !== S[K].pad) $('#padt').value = S[K].pad;
  $('#padl').innerHTML = list.map(({ z, h }, i) => `<li><button data-i="${i}"><small>${partName(z)}</small><q>${esc(h[3])}</q><span>${esc(h[2])}</span></button></li>`).join('') || '<li class="muted">Select any text in the test, then choose Note.</li>';
}
$('#padq').onclick = () => { S.padOpen = false; save(); drawPad(); };
$('#padt').oninput = (e) => { S[K].pad = e.target.value; save(); };
$('#padl').onclick = (e) => {
  const b = e.target.closest('[data-i]');
  if (!b) return;
  const { z, h } = noteList()[+b.dataset.i], p = partOf(z), f = K === 'W' ? 'task' : 'part';
  if (S[K][f] !== p) { S[K][f] = p; at = null; save(); draw(); }
  tab = z[0] === 'q' ? 1 : 0;
  if ($('#tabs')) showTab();
  if (matchMedia('(max-width:860px)').matches) { S.padOpen = false; drawPad(); }
  $(`.zone[data-z="${z}"] mark[data-i="${S[K].hl[z].indexOf(h)}"]`)?.scrollIntoView({ block: 'center' });
};
$('#padc').onclick = (e) => copy(e.currentTarget, `${T.name}, ${PAPERS[K].name} notes\n\n${[S[K].pad.trim(), ...noteList().map(({ z, h }) => `${partName(z)}, "${h[3]}": ${h[2]}`)].filter(Boolean).join('\n')}`);
$('#padx').onclick = () => { // plain highlights on this screen; notes stay
  $$('.zone').forEach((z) => { S[K].hl[z.dataset.z] = (S[K].hl[z.dataset.z] || []).filter((h) => h[2]); refresh(z.dataset.z); });
};

/* ---------- reading ---------- */
const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
const rich = (x) => esc(x).replace(/&lt;(\/?[ib])&gt;/g, '<$1>'); // book text may hold <i> and <b>, nothing else
function reading() {
  K = 'R';
  const R = S.R, i = R.part, p = T.passages[i], l = qs(p);
  let n = -1;
  const para = (t) => {
    if (t.h) return `<h3>${rich(t.h)}</h3>`;
    const body = list(t).map((x) => `<p>${rich(x)}</p>`).join('');
    if (!p.letters) return body;
    n++;
    return `<div class="let"><b>${LETTERS[n]}</b><div>${body}</div></div>`;
  };
  shell('R', {
    tabs: ['Passage', 'Questions'],
    left: `<div class="intro"><b class="p">Part ${i + 1}</b><h1>Reading Passage ${i + 1}</h1><p>You should spend about 20 minutes on <b>Questions ${l[0]}–${l.at(-1)}</b>, which are based on Reading Passage ${i + 1} below.</p></div>
      <div class="zone" data-z="${i}"><h2>${rich(p.title)}</h2>${p.lead ? `<p class="lead">${rich(p.lead)}</p>` : ''}${p.paras.map(para).join('')}${list(p.note).map((x) => `<p class="fnote">${rich(x)}</p>`).join('')}</div>`,
    right: questions(i, p),
    end: () => submit(R, '', endR),
  });
  wireQ();
}
function submit(o, more, fn) {
  const m = all().filter((n) => !o.a[n]).length;
  ask(`Submit your ${PAPERS[K].name} test?`, `${m ? `You have ${m} unanswered question${m > 1 ? 's' : ''}. ` : 'All 40 questions are answered. '}${more}You can’t change answers after this.`, 'Submit and mark', fn);
}
function log(k, r, u, more) { S.hist.push({ d: Date.now(), k: PAPERS[k].name, r, m: mins(u), ...more }); }
function endPaper(k) {
  const o = S[k];
  if (o.done) return;
  K = k; o.done = true;
  const s = score(all()), b = band(s);
  log(k, `${s}/40, band about ${bandText(b)}${o.timed ? '' : ' (no time limit)'}`, o.used, { s, b });
  after(k);
}
const endR = () => endPaper('R');

/* ---------- results ---------- */
function copy(b, t) { const s = $('span', b) || b; navigator.clipboard.writeText(t).then(() => { s.textContent = 'Copied'; }, () => { s.textContent = 'Copy was blocked'; }); }
const rresult = () => { K = 'R'; result(); }, lresult = () => { K = 'L'; result(); };
function result() {
  const o = S[K], s = score(all()), b = band(s), name = PAPERS[K].name;
  page(K, `${name} result`, `<section class="sheet"><div class="score"><div class="ring" style="--p:${s / 40 * 100}"><b>${s}<small>/40</small></b></div>
      <div><p class="bandline">Estimated band ${bandText(b)}</p><div class="meters">${now().parts.map((p, i) => { const l = qs(p); return `<div><b>Part ${i + 1}</b><div class="bar"><i style="width:${score(l) / l.length * 100}%"></i></div><span>${score(l)} of ${l.length}</span></div>`; }).join('')}</div>
        <p class="muted" style="margin-top:14px">${took(o.used)}. The band uses the usual ${K === 'L' ? 'Listening' : 'Academic Reading'} conversion, which shifts slightly from test to test.</p></div></div>
      <div class="acts"><button class="btn main" id="rev">${K === 'L' ? 'Review with audio and script' : 'Review with the passages'}</button><button class="btn" id="cp">${icon('copy', 17)}<span>Copy my mistakes</span></button><button class="btn" data-home>Back to the test</button></div></section>
    <section class="sheet"><h2>Answer key</h2>${now().parts.map((p, i) => { const l = qs(p); return `<h3 style="margin-top:18px">Part ${i + 1}: Questions ${l[0]}–${l.at(-1)}</h3><div class="keys">${l.map((n) =>
      `<button data-n="${n}">${num(n)}<span>${right(n) ? `<b class="ok">${esc(o.a[n])}</b>` : `${o.a[n] ? `<s>${esc(o.a[n])}</s>` : '<span class="muted">No answer</span>'}&ensp;<b>${esc(keyText(n))}</b>`}</span></button>`).join('')}</div>`; }).join('')}</section>`);
  const open = (n) => { const k = K; if (n) S[k].part = now().parts.findIndex((p) => qs(p).includes(n)); else S[k].part = 0; go(k === 'L' ? 'listening' : 'reading'); if (n) focusQ(n); };
  $('#rev').onclick = () => open();
  $$('.keys button').forEach((x) => x.onclick = () => open(+x.dataset.n));
  $('#cp').onclick = (e) => copy(e.currentTarget, `${T.name}, ${name}: ${s}/40, estimated band ${bandText(b)}, ${took(o.used)}.\nMistakes:\n${all().filter((n) => !right(n)).map((n) => `Q${n}: I put "${o.a[n] || 'nothing'}", answer ${keyText(n)}`).join('\n')}`);
}

/* ---------- writing ---------- */
function writing() {
  K = 'W';
  const W = S.W, i = W.task, w = T.writing[i], done = W.done;
  shell('W', {
    tabs: ['Task', 'Your answer'],
    left: `<div class="intro"><b class="p">Part ${i + 1}</b><h1>Writing Task ${i + 1}</h1><p>You should spend about <b>${w.mins} minutes</b> on this task.</p></div>
      <div class="zone" data-z="t${i}">${w.pre ? `<p>${w.pre}</p>` : ''}<div class="topic">${w.topic.map((t) => `<p>${t}</p>`).join('')}</div>${w.post ? `<p>${w.post}</p>` : ''}<p>Write at least ${w.min} words.</p></div>
      ${w.img ? `<img class="map shot" src="${w.img}" alt="${esc(w.alt)}">` : ''}`,
    right: `<div class="pane wr" id="Rr"><textarea id="essay" aria-label="Your answer to Task ${i + 1}" placeholder="Write your answer here." spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off" ${done ? 'readonly' : ''}></textarea><div class="count"><b id="wc"></b><div class="bar"><i></i></div><span class="muted">at least ${w.min}</span></div></div>`,
    end: () => ask('Submit your Writing test?', `${W.t.map((t, j) => `Task ${j + 1}: ${words(t)} words.`).join(' ')} You can’t edit after this.`, 'Submit', endW),
  });
  const t = $('#essay'), count = () => { const n = words(t.value); $('#wc').textContent = `${n} word${n === 1 ? '' : 's'}`; $('.count i').style.width = Math.min(100, n / w.min * 100) + '%'; nav(); };
  t.value = W.t[i];
  t.oninput = () => { W.t[i] = t.value; count(); save(); };
  count();
}
function endW() {
  const W = S.W;
  if (W.done) return;
  W.done = true; K = 'W';
  log('W', W.t.map((t, i) => `Task ${i + 1}: ${words(t)} words`).join(', '), W.used);
  after('W');
}
const plain = (h) => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent; };
const dataURL = async (src) => { const f = await (await fetch(src)).blob(); return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(f); }); };
const overallW = () => { const [a, b] = S.W.marks.map((m) => m?.overall); return a != null && b != null ? roundIelts((a + 2 * b) / 3) : null; };
function wresult() {
  K = 'W';
  const W = S.W, total = overallW(), todo = W.t.some((t, i) => t.trim() && !W.marks[i]);
  page('W', 'Writing result', `<section class="sheet"><div class="head"><span class="disc">${icon('pen-line', 26)}</span><div><h1>${total != null ? `Writing band ${bandText(total)}` : 'Writing submitted'}</h1>
      <p class="muted" style="margin-top:6px">${W.t.map((t, i) => `Task ${i + 1}: ${words(t)} words`).join(', ')}, ${took(W.used)}.${total != null ? ' Task 2 counts double.' : SITE ? ' Marking takes a minute or two.' : ' Copy both answers and paste them into your chat to get them marked.'}</p></div></div>
      <div class="acts">${SITE && todo ? '<button class="btn main" id="mk">Mark my Writing</button>' : ''}<button class="btn ${SITE ? '' : 'main'}" id="cp">${icon('copy', 17)}<span>Copy both answers</span></button><button class="btn" id="rd">See the tasks again</button><button class="btn" data-home>Back to the test</button></div><p class="error" id="me"></p></section>
    ${W.t.map((t, i) => `<section class="sheet"><h2>Task ${i + 1}</h2>${words(t) < T.writing[i].min ? `<p class="bad" style="margin-top:4px">${words(t)} words, under the ${T.writing[i].min} minimum.</p>` : ''}<div class="essay">${esc(t) || 'No answer written.'}</div><div id="m${i}"></div></section>`).join('')}`);
  W.marks.forEach((m, i) => { if (m) renderResult($('#m' + i), { ...m, wordCount: null }, `Task ${i + 1} band`); });
  $('#rd').onclick = () => go('writing');
  $('#cp').onclick = (e) => copy(e.currentTarget, `Please mark my Writing for ${T.name} (${took(W.used)}).\n\n${W.t.map((t, i) => `TASK ${i + 1} (${words(t)} words)\n${t}`).join('\n\n')}`);
  if ($('#mk')) $('#mk').onclick = markWriting;
}
// Sends each task to the site's own Writing marker, one after the other, and keeps the result with the attempt.
async function markWriting() {
  const W = S.W, b = $('#mk');
  b.disabled = true;
  try {
    for (const [i, w] of T.writing.entries()) {
      if (!W.t[i].trim() || W.marks[i]) continue;
      b.textContent = `Marking Task ${i + 1}…`;
      const prompt = [w.pre, ...w.topic, w.post, `Write at least ${w.min} words.`].filter(Boolean).map(plain).join('\n');
      W.marks[i] = await postJSON('/api/mark/writing', { task: `task${i + 1}`, prompt, response: W.t[i], image: w.img ? await dataURL(w.img) : null, feedback: true });
      save();
    }
    const total = overallW(), h = S.hist.filter((x) => x.k === 'Writing').pop();
    if (total != null && h) { h.b = total; h.r = `${h.r.replace(/, band.*/, '')}, band ${bandText(total)}`; save(); }
    if (S.view === 'wresult') wresult();
  } catch (e) {
    if (S.view !== 'wresult') return;
    wresult();
    $('#me').textContent = `Marking stopped: ${e.message}. Your answers are saved, so you can try again.`;
  }
}

/* ---------- listening ---------- */
// Exam mode: the parts play in order, once. Practice mode and review: a player with full controls.
const au = new Audio(), blobs = [];
let loaded = -1;
async function fetchPart(i, cb) {
  if (blobs[i]) return blobs[i];
  const src = T.listening.parts[i].audio;
  try {
    const r = await fetch(src);
    if (!r.ok) throw new Error(r.status);
    const rd = r.body.getReader(), c = [];
    for (let n = 0; ;) { const { done, value } = await rd.read(); if (done) break; c.push(value); n += value.length; cb?.(n); }
    return blobs[i] = URL.createObjectURL(new Blob(c, { type: 'audio/mpeg' }));
  } catch { return src; }
}
let audioFail = false;
async function cue(i, from, play) {
  loaded = i; audioFail = false;
  au.pause();
  const u = await fetchPart(i);
  if (loaded !== i) return;
  au.src = u; au.volume = S.vol; au.playbackRate = 1;
  await new Promise((res) => {
    au.onloadedmetadata = () => { if (from) au.currentTime = from; res(); };
    au.onerror = () => { audioFail = true; res(); };
    au.load();
  });
  if (play) await au.play().catch(() => {});
  if (i < 3) fetchPart(i + 1);
  clock(); drawPlayer();
}
const endL = () => { au.pause(); loaded = -1; endPaper('L'); };
au.onended = () => {
  const L = S.L;
  if (S.view !== 'listening') return;
  if (L.done || !L.timed) { drawPlayer(); return; }
  L.phase = 'wait'; L.wait = T.listening.parts[L.ap].wait;
  save(); clock();
};
function nextPart() {
  const L = S.L;
  if (L.ap === 3) { dlg.close(); endL(); return; }
  L.ap++; L.at = 0; L.phase = 'play'; L.part = L.ap; at = null;
  save(); listening(); cue(L.ap, 0, true);
}
function listenTick(d) {
  const L = S.L;
  if (!L.timed) return;
  if (L.phase === 'wait') { L.wait -= d; if (L.wait <= 0) nextPart(); } else if (loaded === L.ap && au.currentTime) L.at = au.currentTime;
}
// The audioscript of a part: page images, or lines of [seconds, speaker, text] that follow the recording.
const script = (lines, i) => (typeof lines[0] === 'string'
  ? lines.map((x, j) => `<img class="scr" src="${x}" alt="Audioscript for Part ${i + 1}, page ${j + 1}">`).join('')
  : `<div class="zone lines" data-z="s${i}">${lines.map(([t, who, text]) => `<div class="ln" data-at="${t}"><button aria-label="Play from ${mmss(t)}">${mmss(t)}</button><p>${who ? `<b>${esc(who)}:</b> ` : ''}${text}</p></div>`).join('')}</div>`);
function follow() { // marks the line being spoken, and scrolls with it while the line before it is on screen
  const l = $$('.ln'), i = l.findLastIndex((x) => +x.dataset.at <= au.currentTime + 0.15), was = l.findIndex((x) => x.classList.contains('on'));
  if (i === was) return;
  const pane = $('#L').getBoundingClientRect(), r = l[was]?.getBoundingClientRect(), near = !r || (r.bottom > pane.top && r.top < pane.bottom);
  l[was]?.classList.remove('on');
  l[i]?.classList.add('on');
  if (!au.paused && near) l[i]?.scrollIntoView({ block: 'nearest' });
}
function drawPlayer() {
  const D = au.duration || 0, free = $('#pp');
  if ($('#pg')) $('#pg').style.width = (S.L.phase === 'wait' ? 100 : D ? au.currentTime / D * 100 : 0) + '%';
  if (!free) return;
  free.innerHTML = icon(au.paused ? 'play' : 'pause');
  free.setAttribute('aria-label', au.paused ? 'Play' : 'Pause');
  $('#sk').max = D || 1; $('#sk').value = au.currentTime;
  $('#pt').textContent = audioFail ? 'Audio could not load' : D ? `${mmss(au.currentTime)} / ${mmss(D)}` : 'Loading';
  if ($('.ln')) follow();
}
for (const e of ['play', 'pause', 'timeupdate', 'loadedmetadata']) au.addEventListener(e, () => { drawPlayer(); if (e !== 'timeupdate') clock(); });
function listening() {
  K = 'L';
  const L = S.L, i = L.part, p = T.listening.parts[i], l = qs(p), free = L.done || !L.timed;
  const bar = free
    ? `<div class="player"><button class="ib" id="bk" aria-label="Back 5 seconds">−5 s</button><button class="ib round" id="pp" aria-label="Play">${icon('play')}</button><button class="ib" id="fw" aria-label="Forward 5 seconds">+5 s</button><input type="range" id="sk" min="0" max="1" step="any" value="0" aria-label="Position in the recording"><span id="pt"></span><select id="sp" aria-label="Speed">${[0.75, 0.9, 1, 1.15, 1.25].map((v) => `<option value="${v}">${v}×</option>`).join('')}</select>${volume()}</div>`
    : `<div class="player"><span id="ps"></span><div class="bar"><i id="pg"></i></div><button class="btn" id="skip" hidden></button>${volume()}</div>`;
  const intro = `<div class="intro solo"><h1>Part ${i + 1}</h1><p>Listen and answer <b>Questions ${l[0]}–${l.at(-1)}</b>.</p></div>`;
  shell('L', {
    bar, tabs: ['Script', 'Questions'],
    left: L.done ? `<div class="intro"><b class="p">Part ${i + 1}</b><h1>Audioscript</h1><p>Underlined words in the script give each answer.${typeof p.script[0] === 'string' ? '' : ' Choose a time to listen from there.'}</p></div>${script(p.script, i)}` : '',
    right: questions(i, p, !L.done).replace('<div class="zone', (L.done ? '' : intro) + '<div class="zone'),
    end: () => submit(L, L.timed && !(L.ap === 3 && L.phase === 'wait') ? 'The recording has not finished. ' : '', endL),
  });
  wireQ(); wireVolume();
  if (!free) { drawPlayer(); return; }
  if (loaded !== i) cue(i, 0, false);
  $('#pp').onclick = () => (au.paused ? au.play() : au.pause());
  $('#bk').onclick = () => { au.currentTime = Math.max(0, au.currentTime - 5); };
  $('#fw').onclick = () => { au.currentTime = Math.min(au.duration || 0, au.currentTime + 5); };
  $('#sk').oninput = (e) => { au.currentTime = +e.target.value; };
  $('#sp').value = loaded === i ? au.playbackRate : 1;
  $('#sp').onchange = (e) => { au.playbackRate = +e.target.value; };
  if ($('.lines')) $('.lines').onclick = (e) => { const b = e.target.closest('.ln button'); if (b) { au.currentTime = +b.parentElement.dataset.at; au.play(); } };
  drawPlayer();
}

/* ---------- clock ---------- */
function clock() {
  const k = VIEW[S.view], box = $('#clock');
  if (!k || !box) return;
  const o = S[k], put = (t) => { $('span', box).textContent = t; };
  if (o.done) { put('Reviewing'); return; }
  if (k === 'L' && o.timed) {
    const b = $('#skip'), ps = $('#ps'), stuck = au.paused && loaded === o.ap && au.readyState > 1 && !au.ended;
    if (o.phase === 'wait') {
      put(mmss(Math.max(0, o.wait)));
      ps.textContent = o.ap === 3 ? 'The recording has finished. Check all your answers.' : `Check your answers to Part ${o.ap + 1}.`;
      b.hidden = o.ap === 3; b.textContent = 'Next part'; b.onclick = nextPart;
    } else {
      put(`Part ${o.ap + 1} of 4`);
      ps.textContent = audioFail ? 'The audio could not load. Reload the page.' : stuck ? 'The recording has stopped' : au.paused ? 'Loading the recording' : `Part ${o.ap + 1} is playing`;
      b.hidden = !stuck; b.textContent = 'Continue the recording'; b.onclick = () => au.play();
    }
    return;
  }
  if (!o.timed) { put(`${Math.floor(o.used / 60)} min used`); return; }
  const l = Math.max(0, Math.ceil(o.left));
  put(l > 300 ? `${Math.ceil(l / 60)} min left` : `${mmss(l)} left`);
  box.classList.toggle('low', l <= 600);
}
setInterval(() => {
  const t = Date.now(), d = (t - last) / 1000, k = VIEW[S.view];
  last = t;
  if (!k || S[k].done) return;
  const o = S[k];
  o.used += d;
  if (k === 'L') listenTick(d);
  else if (o.timed) { o.left -= d; if (o.left <= 0) { o.used = 3600; closePop(true); dlg.close(); (k === 'R' ? endR : endW)(); return; } }
  clock(); save();
}, 1000);

function render() {
  if (S.view !== 'listening') au.pause();
  if (sel) closePop(true);
  look();
  ({ home, reading, writing, listening, rresult, lresult, wresult })[S.view]();
  if (!VIEW[S.view]) drawPad();
}
function boot(d) {
  try { const s = d?.R ? d : JSON.parse(localStorage.getItem(KEY)); if (s) S = { ...S, ...s }; } catch { /* nothing saved */ }
  for (const k of 'LRW') S[k] = { ...fresh[k](), ...S[k] };
  // Reloading stays on the same screen. Arriving from the library shows the overview, or the paper named in the address.
  const stay = d?.R || performance.getEntriesByType('navigation')[0]?.type === 'reload', want = VIEW[location.hash.slice(1)];
  if (want || !stay || (S.view === 'listening' && !S.L.done)) S.view = 'home';
  last = Date.now();
  render();
  if (!want) return;
  history.replaceState(null, '', location.pathname);
  if (S[want].done) go(RESULT[want]); else if (S[want].started) resume(want); else launch(want);
}
window.claude?.hot?.snapshot?.(() => S);
if (window.claude?.hot?.ready) window.claude.hot.ready(boot); else boot(window.claude?.hot?.data);
}
