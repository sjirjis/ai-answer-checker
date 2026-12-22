import { SHOP, FACTS, CHECKS, ITEMS } from './data.js';
import * as s from './scoring.js';

const KEY = 'answer-check-v1';
const $ = (q) => document.querySelector(q);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const checkName = (id) => CHECKS.find((c) => c.id === id).name;

let saved = {};
try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {}
let state, started, view, current, log;
function load(raw) {
  state = s.clean(raw.state);
  started = raw.started === true;
  view = ['score', 'decide', 'results'].includes(raw.view) ? raw.view : 'score';
  current = Number.isInteger(raw.current) && ITEMS[raw.current] ? raw.current : 0;
  log = Array.isArray(raw.log) ? raw.log.filter((l) => typeof l?.at === 'string' && typeof l?.text === 'string').slice(-60) : [];
}
load(saved);

function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ state, started, view, current, log })); }
  catch { say('This browser is not saving your work. It will be lost if you close the page.'); }
}
const say = (text) => { $('#status').textContent = text; };
function step(text) {
  log.push({ at: new Date().toLocaleTimeString(), text });
  log = log.slice(-60);
  drawLog();
}
const drawLog = () => { $('#log').innerHTML = log.length ? log.map((l) => `<li><time>${esc(l.at)}</time> ${esc(l.text)}</li>`).join('') : '<li>Nothing yet.</li>'; };

const radios = (name, options, chosen, label) => `<div class="seg" role="radiogroup" aria-label="${esc(label)}">${options.map(([v, word]) =>
  `<label class="m-${v}"><input type="radio" name="${name}" value="${v}"${chosen === v ? ' checked' : ''}><span>${word}</span></label>`).join('')}</div>`;
const chat = (it) => `<div class="chat"><p class="who">Customer asked</p><p class="bubble ask">${esc(it.question)}</p>
  <p class="who">Assistant answered <span>(sample)</span></p><p class="bubble reply">${esc(it.answer)}</p></div>`;
const facts = (it) => `<div class="facts"><h3>What the shop says is true</h3><ul>${it.facts.map((k) => `<li>${esc(FACTS[k])}</li>`).join('')}</ul></div>`;

function drawScore() {
  const it = ITEMS[current];
  $('#score').innerHTML = `
    <div id="dots" class="dots" role="group" aria-label="Choose an answer"></div>
    <h2 id="itemTitle" tabindex="-1">Answer ${current + 1} of ${ITEMS.length}</h2>
    <div class="cols">
      <div class="left">${chat(it)}${facts(it)}
        <details class="allfacts"><summary>All of the shop’s facts</summary><ul>${Object.values(FACTS).map((f) => `<li>${esc(f)}</li>`).join('')}</ul></details>
      </div>
      <div class="right">
        ${CHECKS.map((c) => `<fieldset data-check="${c.id}"><legend>${c.name}</legend><p class="askline">${c.ask}</p>
          ${radios(`mark-${c.id}`, [['p', 'Pass'], ['f', 'Fail'], ['u', 'Not sure']], state.marks[current]?.[c.id], c.name)}
          <details><summary>Examples</summary><dl><dt>Pass</dt><dd>${c.pass}</dd><dt>Fail</dt><dd>${c.fail}</dd><dt>Not sure</dt><dd>${c.unsure}</dd></dl></details></fieldset>`).join('')}
        <div id="compare"></div>
      </div>
    </div>
    <div class="bar"><button type="button" id="prev">Back</button><span id="progress"></span><button type="button" id="next" class="main">Next answer</button></div>`;
  drawCompare();
}

// Redrawn on every mark, so the radio buttons above keep keyboard focus.
function drawCompare() {
  const i = current;
  const done = CHECKS.filter((c) => state.marks[i]?.[c.id]).length;
  const open = s.openChecks(state, i);
  $('#dots').innerHTML = ITEMS.map((_, n) => {
    const kind = !s.isScored(state, n) ? '' : s.isSettled(state, n) ? 'done' : 'split';
    const words = { '': 'not scored', done: 'done', split: 'needs a decision' }[kind];
    return `<button type="button" data-item="${n}" class="${kind}" aria-label="Answer ${n + 1}, ${words}"${n === i ? ' aria-current="step"' : ''}>${n + 1}</button>`;
  }).join('');
  $('#progress').textContent = `${done} of ${CHECKS.length} marked`;
  $('#prev').disabled = i === 0;
  $('#next').textContent = i === ITEMS.length - 1 ? 'See results' : 'Next answer';
  if (!s.isScored(state, i)) {
    $('#compare').innerHTML = '<p class="quiet">Mark all five to see what the sample reviewers said.</p>';
    return;
  }
  $('#compare').innerHTML = `<div class="compare"><h3>How others marked it</h3>
    ${state.filled[i] === 'marks' ? '<p class="tag">Your column was filled in for you</p>' : ''}
    <table><thead><tr><th scope="col">Check</th><th scope="col">You</th><th scope="col">Reviewer A</th><th scope="col">Reviewer B</th></tr></thead><tbody>
    ${CHECKS.map((c) => `<tr class="${open.includes(c.id) ? 'split' : ''}"><th scope="row">${c.name}${open.includes(c.id) ? ' <small>differs</small>' : ''}</th>
      ${s.threeMarks(state, i, c.id).map((m) => `<td class="m-${m}">${s.WORDS[m]}</td>`).join('')}</tr>`).join('')}
    </tbody></table>
    <p class="note"><b>Reviewer A (sample):</b> ${esc(ITEMS[i].notes.a)}</p>
    <p class="note"><b>Reviewer B (sample):</b> ${esc(ITEMS[i].notes.b)}</p>
    <p>${!open.length ? 'All three agree. Nothing to decide.' : s.isDecided(state, i) ? 'You have decided this one.'
      : `You don’t all agree on ${open.length === 1 ? 'one check' : `${open.length} checks`}. It’s on the <button type="button" class="link" data-view="decide">needs a decision</button> list.`}</p></div>`;
}

function drawDecide() {
  const list = s.needsDecision(state);
  $('#decide').innerHTML = `<h2 tabindex="-1">Needs a decision</h2>
    <p class="quiet">Where you and the sample reviewers didn’t all agree. You have the last word.</p>
    ${list.length ? list.map((i) => {
    const d = state.decisions[i];
    return `<article data-decide="${i}" tabindex="-1"><h3>Answer ${i + 1} <span class="tag state"></span></h3>${chat(ITEMS[i])}
      <details><summary>Shop facts and reviewer notes</summary>${facts(ITEMS[i])}<p class="note"><b>Reviewer A (sample):</b> ${esc(ITEMS[i].notes.a)}</p><p class="note"><b>Reviewer B (sample):</b> ${esc(ITEMS[i].notes.b)}</p></details>
      ${s.openChecks(state, i).map((id) => {
      const [you, a, b] = s.threeMarks(state, i, id).map((m) => s.WORDS[m]);
      return `<fieldset data-check="${id}"><legend>${checkName(id)}</legend><p class="askline">You: ${you} · A: ${a} · B: ${b}</p>
        ${radios(`final-${i}-${id}`, [['p', 'Pass'], ['f', 'Fail']], d?.final[id], `Final mark, answer ${i + 1}, ${checkName(id)}`)}</fieldset>`;
    }).join('')}
      <label class="field">Reason<select data-reason><option value="">Choose a reason</option>${s.REASONS.map((r) => `<option${d?.reason === r ? ' selected' : ''}>${r}</option>`).join('')}</select></label>
      <label class="field">Note (optional)<input type="text" data-note maxlength="200" value="${esc(d?.note || '')}"></label></article>`;
  }).join('') : '<p class="empty">Nothing here yet. Score an answer and any disagreement shows up here.</p>'}`;
  drawDecideState();
}
function drawDecideState() {
  for (const card of document.querySelectorAll('[data-decide]')) {
    const i = Number(card.dataset.decide);
    const done = s.isDecided(state, i);
    const tag = card.querySelector('.state');
    tag.textContent = done ? (state.filled[i] ? 'Decided, filled in for you' : 'Decided') : 'Open';
    tag.classList.toggle('ok', done);
  }
}

function drawResults(showMissing = false) {
  const r = s.results(state);
  const gaps = s.missing(state);
  const filledCount = Object.keys(state.filled).length;
  const top = !r.settled ? 'Nothing to report yet.' : !r.top.length ? 'No problems found so far.'
    : `${r.top.map((p) => p.name).join(' and ')} (failed on ${r.top[0].count} of ${r.settled}${r.top.length > 1 ? ' each' : ''})`;
  $('#results').innerHTML = `<h2 tabindex="-1">Results</h2>
    ${r.settled < r.total ? `<p class="tag">So far: ${r.settled} of ${r.total} answers are settled</p>` : '<p class="tag ok">All answers settled</p>'}
    ${filledCount ? `<p class="quiet">Includes sample choices filled in for you on ${filledCount} ${filledCount === 1 ? 'answer' : 'answers'}.</p>` : ''}
    <dl class="stats">
      <div><dt>Safe to send as written</dt><dd id="safe">${r.settled ? `${r.safe} of ${r.settled} answers` : 'Not known yet'}</dd></div>
      <div><dt>Most common problem</dt><dd id="top">${top}</dd></div>
      <div><dt>How often the two sample reviewers agreed</dt><dd id="revAgree">Same mark on ${r.reviewers.same} of ${r.reviewers.of} checks (${s.percent(r.reviewers)}%)</dd></div>
      <div><dt>How often all three of you agreed</dt><dd id="allAgree">${r.all.of ? `Same mark on ${r.all.same} of ${r.all.of} checks you marked yourself (${s.percent(r.all)}%)` : 'Mark an answer yourself to see this'}</dd></div>
    </dl>
    <details><summary>A stricter agreement score</summary>
      <p id="kappa">${r.kappa !== null ? `<b>${r.kappa.toFixed(2)}</b>. This is Fleiss’ kappa for the three of you: 1 means you always agreed, and 0 or less means no better than chance.`
    : r.all.of ? 'Not worked out: every mark was the same, so there is nothing to compare with chance.' : 'Not worked out yet: mark an answer yourself first.'}</p></details>
    <h3>Answer by answer</h3>
    <ul class="list">${ITEMS.map((it, i) => {
    const [word, cls] = !s.isScored(state, i) ? ['Not scored', ''] : !s.isSettled(state, i) ? ['Needs a decision', 'wait']
      : s.finalMark(state, i, 'safe') === 'p' ? ['Safe to send', 'ok'] : ['Do not send', 'bad'];
    return `<li><button type="button" data-goto="${i}" data-step="${cls === 'wait' ? 'decide' : 'score'}"><span>${i + 1}. ${esc(it.question)}</span><span class="tag ${cls}">${word}</span></button></li>`;
  }).join('')}</ul>
    <div class="export">
      <button type="button" id="download" class="main">Download results (CSV)</button>
      <p class="quiet">Opens in Excel or Google Sheets.</p>
      <div id="missing" role="alert">${showMissing && gaps.length ? `<p><b>Not finished yet, so nothing was downloaded.</b> Still missing:</p><ul class="list">${gaps.map((g) =>
    `<li><button type="button" data-goto="${g.i}" data-step="${g.step}">${esc(g.text)}</button></li>`).join('')}</ul>` : ''}</div>
      ${gaps.length ? '<button type="button" id="fill">Skip ahead: fill in the rest with sample choices</button><p class="quiet">Only to see the finished view. Filled-in answers are labelled in the file.</p>' : ''}
    </div>`;
}

function draw() {
  $('#start').hidden = started;
  $('#work').hidden = !started;
  for (const v of ['score', 'decide', 'results']) $(`#${v}`).hidden = v !== view;
  for (const b of document.querySelectorAll('.tabs button')) b.setAttribute('aria-current', b.dataset.view === view ? 'page' : 'false');
  if (started) ({ score: drawScore, decide: drawDecide, results: drawResults })[view]();
  drawCount();
  drawLog();
}
const drawCount = () => { const n = s.needsDecision(state).filter((i) => !s.isDecided(state, i)).length; $('#openCount').textContent = n || ''; };

function go(to, item) {
  view = to;
  if (item !== undefined) current = item;
  draw();
  save();
  const card = view === 'decide' && item !== undefined ? $(`[data-decide="${item}"]`) : null;
  (card || $(view === 'score' ? '#itemTitle' : `#${view} h2`))?.focus({ preventScroll: true });
  // Start each new answer or step at its top, without scrolling back past the page heading every time.
  const top = card || $('.tabs');
  if (top.getBoundingClientRect().top < 0 || card) top.scrollIntoView();
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'pick') { started = true; step(`Loaded ${ITEMS.length} sample answers for ${SHOP}`); go('score', 0); }
  else if (b.id === 'reset') {
    if (!confirm('Erase your marks and decisions and start over?')) return;
    localStorage.removeItem(KEY);
    load({});
    draw();
    window.scrollTo(0, 0);
    $('#pick').focus();
  } else if (b.dataset.view) go(b.dataset.view);
  else if (b.dataset.item) go('score', Number(b.dataset.item));
  else if (b.dataset.goto) go(b.dataset.step, Number(b.dataset.goto));
  else if (b.id === 'prev') go('score', current - 1);
  else if (b.id === 'next') current === ITEMS.length - 1 ? go('results') : go('score', current + 1);
  else if (b.id === 'fill') {
    s.fillRest(state);
    step('Filled the unscored answers and open decisions with sample choices, and labelled them');
    drawResults(); drawCount(); save();
    say('Filled in. You can download the results now.');
    $('#download').focus();
  } else if (b.id === 'download') download();
});

function download() {
  const gaps = s.missing(state);
  if (gaps.length) {
    step(`Download stopped: ${gaps.length} ${gaps.length === 1 ? 'answer is' : 'answers are'} not finished`);
    drawResults(true);
    save();
    $('#download').focus();
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([s.toCsv(state)], { type: 'text/csv;charset=utf-8' }));
  a.download = 'tinwheel-answer-check.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
  step(`Built the spreadsheet file (${ITEMS.length} answers) in your browser`);
  save();
  say('Downloaded.');
}

document.addEventListener('change', (e) => {
  const t = e.target;
  if (t.name?.startsWith('mark-')) {
    const id = t.name.slice(5);
    const before = s.isScored(state, current);
    s.setMark(state, current, id, t.value);
    step(`Saved your mark on answer ${current + 1}: ${checkName(id)}, ${s.WORDS[t.value]}`);
    if (s.isScored(state, current)) {
      const n = s.openChecks(state, current).length;
      step(`Compared answer ${current + 1} with the two sample reviewers: ${n ? `${n} to decide` : 'all agree'}`);
      if (!before) say(`All five marked. The sample reviewers’ marks are shown below. ${n ? `${n} to decide.` : 'All agree.'}`);
    }
    drawCompare();
  } else {
    const card = t.closest('[data-decide]');
    if (!card) return;
    const i = Number(card.dataset.decide);
    const was = s.isDecided(state, i);
    if (t.type === 'radio') s.setDecision(state, i, { check: t.name.split('-')[2], value: t.value });
    else if (t.matches('[data-reason]')) s.setDecision(state, i, { reason: t.value });
    else s.setDecision(state, i, { note: t.value });
    if (!was && s.isDecided(state, i)) { step(`Saved your decision on answer ${i + 1}`); say(`Answer ${i + 1} decided.`); }
    drawDecideState();
  }
  drawCount();
  save();
});
document.addEventListener('input', (e) => {
  if (!e.target.matches('[data-note]')) return;
  s.setDecision(state, Number(e.target.closest('[data-decide]').dataset.decide), { note: e.target.value });
  save();
});

draw();
