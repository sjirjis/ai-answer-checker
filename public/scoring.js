// Scoring, comparison, results and the CSV file. No page code here, so it can be tested on its own.
import { CHECKS, ITEMS, FACTS } from './data.js';

export const WORDS = { p: 'Pass', f: 'Fail', u: 'Not sure' };
export const REASONS = [
  'The shop’s facts settle it',
  'It could cost the shop money or trust',
  'It could put the customer at risk',
  'Close enough for a customer',
  'My judgment as the owner',
];

// marks[i] = { facts: 'p', ... }; decisions[i] = { final: { facts: 'f' }, reason, note }
// filled[i] = 'marks' or 'decision' when the skip-ahead button entered them, not the visitor
export const blank = () => ({ marks: {}, decisions: {}, filled: {} });

// Anything read back from the browser is checked, so a damaged copy starts fresh instead of breaking the page.
export function clean(raw) {
  const state = blank();
  if (!raw || typeof raw !== 'object') return state;
  ITEMS.forEach((_, i) => {
    for (const { id } of CHECKS) {
      const m = raw.marks?.[i]?.[id];
      if (WORDS[m]) (state.marks[i] ||= {})[id] = m;
    }
    const d = raw.decisions?.[i];
    if (d && typeof d === 'object') {
      const out = { final: {}, reason: REASONS.includes(d.reason) ? d.reason : '', note: typeof d.note === 'string' ? d.note.slice(0, 200) : '' };
      for (const { id } of CHECKS) if (d.final?.[id] === 'p' || d.final?.[id] === 'f') out.final[id] = d.final[id];
      state.decisions[i] = out;
    }
    if (['marks', 'decision'].includes(raw.filled?.[i])) state.filled[i] = raw.filled[i];
  });
  return state;
}

export const reviewerMark = (i, who, checkId) => ITEMS[i].reviewers[who][CHECKS.findIndex((c) => c.id === checkId)];
export const isScored = (state, i) => CHECKS.every((c) => state.marks[i]?.[c.id]);
export const threeMarks = (state, i, id) => [state.marks[i]?.[id], reviewerMark(i, 'a', id), reviewerMark(i, 'b', id)];

// A check needs a decision when the three marks differ, or all three are "not sure".
export function openChecks(state, i) {
  if (!isScored(state, i)) return [];
  return CHECKS.filter(({ id }) => { const m = threeMarks(state, i, id); return m.some((x) => x !== m[0]) || m[0] === 'u'; }).map((c) => c.id);
}
export const needsDecision = (state) => ITEMS.map((_, i) => i).filter((i) => openChecks(state, i).length);
export function isDecided(state, i) {
  const d = state.decisions[i];
  return !!d?.reason && openChecks(state, i).every((id) => d.final[id]);
}
export const isSettled = (state, i) => isScored(state, i) && (!openChecks(state, i).length || isDecided(state, i));

// Changing a mark throws away the old decision for that answer.
export function setMark(state, i, id, value) {
  if (state.marks[i]?.[id] === value) return;
  (state.marks[i] ||= {})[id] = value;
  delete state.decisions[i];
  delete state.filled[i];
}

export function finalMark(state, i, id) {
  if (!isSettled(state, i)) return '';
  return openChecks(state, i).includes(id) ? state.decisions[i].final[id] : state.marks[i][id];
}

export function missing(state) {
  const list = [];
  ITEMS.forEach((_, i) => {
    const unmarked = CHECKS.filter((c) => !state.marks[i]?.[c.id]);
    if (unmarked.length === CHECKS.length) return list.push({ i, step: 'score', text: `Answer ${i + 1}: not scored yet` });
    if (unmarked.length) return list.push({ i, step: 'score', text: `Answer ${i + 1}: still to mark: ${unmarked.map((c) => c.name).join(', ')}` });
    const d = state.decisions[i];
    const open = openChecks(state, i);
    if (!open.length) return;
    const want = open.filter((id) => !d?.final[id]).map((id) => CHECKS.find((c) => c.id === id).name);
    if (!d?.reason) want.push('a reason');
    if (want.length) list.push({ i, step: 'decide', text: `Answer ${i + 1}: needs your decision on ${want.join(', ')}` });
  });
  return list;
}

// Fleiss' kappa. rows[n] = how many raters chose each category for item n; every row has the same number of raters.
// Returns null when it cannot be worked out: nothing to compare, or every mark is the same (chance agreement is 100%).
export function fleissKappa(rows) {
  if (!rows.length) return null;
  const raters = rows[0].reduce((a, b) => a + b, 0);
  if (raters < 2 || rows.some((r) => r.reduce((a, b) => a + b, 0) !== raters)) return null;
  const total = raters * rows.length;
  const shares = rows[0].map((_, j) => rows.reduce((sum, r) => sum + r[j], 0) / total);
  if (shares.some((s) => s === 1)) return null;
  const chance = shares.reduce((sum, s) => sum + s * s, 0);
  const seen = rows.reduce((sum, r) => sum + r.reduce((a, n) => a + n * (n - 1), 0) / (raters * (raters - 1)), 0) / rows.length;
  return (seen - chance) / (1 - chance);
}

export function results(state) {
  const settled = ITEMS.map((_, i) => i).filter((i) => isSettled(state, i));
  const safe = settled.filter((i) => finalMark(state, i, 'safe') === 'p').length;
  // "Safe to send" is the overall verdict, so it is not counted as a kind of problem.
  const problems = CHECKS.filter((c) => c.id !== 'safe')
    .map((c) => ({ name: c.name, count: settled.filter((i) => finalMark(state, i, c.id) === 'f').length }));
  const most = Math.max(...problems.map((p) => p.count));
  const top = most ? problems.filter((p) => p.count === most) : [];

  const reviewers = { same: 0, of: ITEMS.length * CHECKS.length };
  ITEMS.forEach((_, i) => CHECKS.forEach(({ id }) => { if (reviewerMark(i, 'a', id) === reviewerMark(i, 'b', id)) reviewers.same++; }));

  // Only marks the visitor made themselves count towards agreement with the visitor.
  const own = ITEMS.map((_, i) => i).filter((i) => isScored(state, i) && state.filled[i] !== 'marks');
  const all = { same: 0, of: own.length * CHECKS.length };
  const rows = [];
  for (const i of own) for (const { id } of CHECKS) {
    const m = threeMarks(state, i, id);
    if (m.every((x) => x === m[0])) all.same++;
    rows.push(Object.keys(WORDS).map((k) => m.filter((x) => x === k).length));
  }
  return { settled: settled.length, total: ITEMS.length, safe, problems, top, reviewers, all, ownAnswers: own.length, kappa: fleissKappa(rows) };
}

export const percent = ({ same, of }) => (of ? Math.round((same / of) * 100) : null);

// A spreadsheet treats a cell starting with = + - or @ as a formula. A leading apostrophe keeps it as text.
export const cell = (value) => {
  let s = String(value ?? '');
  if (/^[\s]*[=+\-@＝＋－＠]|^[\t\r\n]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
};

export function headings() {
  return ['Answer', 'Customer question', 'AI answer (sample, written in advance)', 'Shop facts',
    ...CHECKS.flatMap((c) => [`${c.name}: you`, `${c.name}: sample reviewer A`, `${c.name}: sample reviewer B`, `${c.name}: final`]),
    'Safe to send', 'Reason for decision', 'Note', 'Your marks'];
}

export function toCsv(state) {
  const gaps = missing(state);
  if (gaps.length) throw new Error(`Not finished: ${gaps.map((g) => g.text).join('; ')}`);
  const rows = ITEMS.map((it, i) => {
    const decided = openChecks(state, i).length ? state.decisions[i] : null;
    return [i + 1, it.question, it.answer, it.facts.map((k) => FACTS[k]).join(' '),
      ...CHECKS.flatMap(({ id }) => [...threeMarks(state, i, id), finalMark(state, i, id)].map((m) => WORDS[m])),
      finalMark(state, i, 'safe') === 'p' ? 'Yes' : 'No', decided?.reason || 'All three agreed', decided?.note || '',
      state.filled[i] === 'marks' ? 'Filled in for you' : state.filled[i] ? 'Marked by you, decision filled in' : 'Marked by you'];
  });
  return '\ufeff' + [headings(), ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

// The visitor's own decision replaces a filled-in one.
export function setDecision(state, i, { check, value, reason, note }) {
  const d = (state.decisions[i] ||= { final: {}, reason: '', note: '' });
  if (check) d.final[check] = value;
  if (reason !== undefined) d.reason = reason;
  if (note !== undefined) d.note = note.slice(0, 200);
  if (state.filled[i] === 'decision') delete state.filled[i];
}

// Lets a visitor see the finished view without 60 taps. Filled answers are flagged on screen and in the file.
export function fillRest(state) {
  ITEMS.forEach((_, i) => {
    if (!isScored(state, i)) {
      for (const { id } of CHECKS) if (!state.marks[i]?.[id]) (state.marks[i] ||= {})[id] = reviewerMark(i, 'a', id);
      state.filled[i] = 'marks';
    }
    if (openChecks(state, i).length && !isDecided(state, i)) {
      const old = state.decisions[i];
      const final = {};
      for (const id of openChecks(state, i)) final[id] = old?.final[id] || (reviewerMark(i, 'a', id) === 'p' ? 'p' : 'f');
      state.decisions[i] = { final, reason: old?.reason || 'The shop’s facts settle it', note: old?.note || '' };
      state.filled[i] ||= 'decision';
    }
  });
}
