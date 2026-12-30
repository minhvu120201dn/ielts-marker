// Shared by the marker pages and the practice tests: helpers, icons, the site header and the marking result.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Icons from Lucide (https://lucide.dev), ISC License, Copyright (c) 2026 Lucide Icons and Contributors.
// Parts derived from Feather, MIT License, Copyright (c) 2013-present Cole Bemis.
const ICONS = {
  'headphones': '<path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3"/>',
  'book-open': '<path d="M12 5v16"/><path d="M20.001 19A2 2 0 0 0 22 17V5a2 2 0 0 0-1.999-2L16 3.002A5 5 0 0 0 12 5a5 5 0 0 0-4-2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 1.999 2H8a5 5 0 0 1 4 2 5 5 0 0 1 4-2z"/>',
  'pen-line': '<path d="M13 21h8"/><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/>',
  'mic': '<path d="M12 19v3"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><rect x="9" y="2" width="6" height="13" rx="3"/>',
  'mic-off': '<path d="M12 19v3"/><path d="M15 9.34V5a3 3 0 0 0-5.68-1.33"/><path d="M16.95 16.95A7 7 0 0 1 5 12v-2"/><path d="M18.89 13.23A7 7 0 0 0 19 12v-2"/><path d="m2 2 20 20"/><path d="M9 9v3a3 3 0 0 0 5.12 2.12"/>',
  'user-round': '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  'clock': '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  'notebook-pen': '<path d="M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4"/><path d="M2 6h4"/><path d="M2 10h4"/><path d="M2 14h4"/><path d="M2 18h4"/><path d="M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z"/>',
  'highlighter': '<path d="m9 11-6 6v3h9l3-3"/><path d="m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4"/>',
  'maximize': '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
  'a-large-small': '<path d="m15 16 2.536-7.328a1.02 1.02 1 0 1 1.928 0L22 16"/><path d="M15.697 14h5.606"/><path d="m2 16 4.039-9.69a.5.5 0 0 1 .923 0L11 16"/><path d="M3.304 13h6.392"/>',
  'list-checks': '<path d="M13 5h8"/><path d="M13 12h8"/><path d="M13 19h8"/><path d="m3 17 2 2 4-4"/><path d="m3 7 2 2 4-4"/>',
  'send': '<path d="M10.03 15.76a3 3 0 0 0-1.8-1.8l-5.71-2.08a1 1 0 0 1 .1-1.8l17-7a1 1 0 0 1 1.3 1.3l-7 17a1 1 0 0 1-1.86-.04z"/><path d="M20.7 3.3 9.34 14.66"/>',
  'chevron-left': '<path d="m15 18-6-6 6-6"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'arrow-left': '<path d="m12 19-7-7 7-7"/><path d="M19 12H5"/>',
  'arrow-right': '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
  'play': '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
  'pause': '<rect x="14" y="3" width="5" height="18" rx="1"/><rect x="5" y="3" width="5" height="18" rx="1"/>',
  'volume-2': '<path d="M11 4.702a.705.705 0 0 0-1.203-.498L6.413 7.587A1.4 1.4 0 0 1 5.416 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.416a1.4 1.4 0 0 1 .997.413l3.383 3.384A.705.705 0 0 0 11 19.298z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.364 18.364a9 9 0 0 0 0-12.728"/>',
  'bookmark': '<path d="M17 3a2 2 0 0 1 2 2v15a1 1 0 0 1-1.496.868l-4.512-2.578a2 2 0 0 0-1.984 0l-4.512 2.578A1 1 0 0 1 5 20V5a2 2 0 0 1 2-2z"/>',
  'check': '<path d="M20 6 9 17l-5-5"/>',
  'x': '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  'trash-2': '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  'copy': '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  'layers': '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
  'sticky-note': '<path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z"/><path d="M15 3v5a1 1 0 0 0 1 1h5"/>',
  'rotate-ccw': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  'history': '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
};
const icon = (name, size = 20) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

// The four papers of a practice test. The codes L, R, W and S are used in saved progress.
const PAPERS = {
  L: { name: 'Listening', path: 'listening', icon: 'headphones', about: '4 parts, 40 questions, about 30 minutes' },
  R: { name: 'Reading', path: 'reading', icon: 'book-open', about: '3 passages, 40 questions, 60 minutes' },
  W: { name: 'Writing', path: 'writing', icon: 'pen-line', about: '2 tasks, 60 minutes' },
  S: { name: 'Speaking', path: 'speaking', icon: 'mic', about: '3 parts, 11 to 14 minutes' },
};

const LOGO = '<svg width="34" height="34" viewBox="0 0 40 40" fill="none" stroke-width="5" aria-hidden="true"><path d="M22 3.6A16.5 16.5 0 0 1 36.4 18" stroke="#4fc3d3"/><path d="M36.4 22A16.5 16.5 0 0 1 22 36.4" stroke="#6fcf8f"/><path d="M18 36.4A16.5 16.5 0 0 1 3.6 22" stroke="#f3b562"/><path d="M3.6 18A16.5 16.5 0 0 1 18 3.6" stroke="#ee86a4"/><path d="m13.5 20.5 4.5 4.5 8.5-9.5" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

// `active` is practice, writing or speaking. The same header is used on every page of the site.
function siteHeader(active) {
  const item = (id, name, ic) => `<a href="/#${id}" data-tab="${id}"${id === active ? ' aria-current="page"' : ''}>${icon(ic, 18)}<span>${name}</span></a>`;
  return `<div class="wrap"><a class="brand" href="/#practice">${LOGO}<span>IELTS Marker</span></a>
    <nav aria-label="Main">${item('practice', 'Practice tests', 'layers')}${item('writing', 'Writing<i> marker</i>', 'pen-line')}${item('speaking', 'Speaking<i> marker</i>', 'mic')}</nav></div>`;
}

async function postJSON(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

const countWords = (t) => (t.trim().match(/[A-Za-z0-9\u00C0-\u024F]+(?:['\u2019-][A-Za-z0-9\u00C0-\u024F]+)*/g) || []).length;
function roundIelts(x) { const w = Math.floor(x), f = x - w; return f < 0.25 ? w : f < 0.75 ? w + 0.5 : w + 1; }

// ---------- saved practice results (this browser only) ----------
// A test in practice/cam21-test2/ keeps its progress under the localStorage key "ielts-cam21-t2".
function practiceState(folder) {
  try { return JSON.parse(localStorage.getItem('ielts-' + folder.replace('-test', '-t'))) || null; } catch { return null; }
}
// Older attempts only have the text "33/40, band about 7.5"; newer ones also store numbers.
function readAttempt(h) {
  const m = /^(\d+)\/40, band about ([\d.]+)?/.exec(h.r || '');
  return { ...h, s: h.s ?? (m ? +m[1] : null), b: h.b ?? (m && m[2] ? +m[2] : null) };
}
const bandText = (b) => (b == null ? 'below 2.5' : b.toFixed(1));

// ---------- the Speaking interview ----------
// A book prints only the topics, the questions and the card. This adds what the examiner says around them. Each step is one
// answer: `q` as printed, and `say`, the sentences spoken (the last one is the question itself). A test's recorded voice is
// looked up by these sentences, so changing one means recording it again.
const EXAMINER = {
  opening: ['Do you work, or are you a student?', 'What do you like most about your work or your studies?'],
  start: 'All right? Remember, you have one to two minutes for this, so don’t worry if I stop you. I’ll tell you when the time is up. Can you start speaking now, please?',
  thanks: 'Thank you.',
  end: 'Thank you very much. That is the end of the speaking test.',
};
function interview(s) {
  const low = (t) => (/^[A-Z][a-z]/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
  const aloud = (q) => q.replace(/\s*\[Why\/Why not\?\]/i, ' Why, or why not?').replace(/\s*\[Why\?\]/i, ' Why?');
  const steps = (part, topic, qs, lead) => qs.map((q, i) => ({ part, topic, q, say: i ? [aloud(q)] : [lead, aloud(q)] }));
  return [
    ...steps(0, 'Opening questions', EXAMINER.opening, 'Hello. In this first part of the test, I’d like to ask you some questions about yourself. Let’s talk about what you do.'),
    ...steps(0, s.topic, s.qs, `Now, let’s talk about ${low(s.topic)}.`),
    { part: 1, topic: s.card, q: s.card, card: true, say: ['Now, I’m going to give you a topic, and I’d like you to talk about it for one to two minutes. Before you talk, you’ll have one minute to think about what you’re going to say. You can make some notes if you wish.', s.card.replace(/^Describe/, 'I’d like you to describe')] },
    ...s.talk.flatMap(([topic, qs], i) => steps(2, topic, qs, i ? `Now, let’s talk about ${low(topic)}.` : `We’ve been talking about your topic, and I’d like to ask you some more general questions related to it. Let’s consider, first of all, ${low(topic)}.`)),
  ];
}

// ---------- tiny Markdown renderer for feedback ----------
const inline = (s) => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`(.+?)`/g, '<code>$1</code>').replace(/-&gt;/g, '\u2192');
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

// ---------- marking result ----------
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
