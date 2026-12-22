import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../public/scoring.js';
import { CHECKS, ITEMS, FACTS } from '../public/data.js';

const near = (a, b) => assert(Math.abs(a - b) < 1e-3, `${a} is not ${b}`);
const score = (state, i, marks) => CHECKS.forEach((c, n) => s.setMark(state, i, c.id, marks[n]));
const asA = (state, i) => score(state, i, ITEMS[i].reviewers.a);

test('sample data is complete', () => {
  assert(ITEMS.length >= 10 && ITEMS.length <= 12);
  for (const it of ITEMS) {
    for (const who of ['a', 'b']) assert.match(it.reviewers[who], /^[pfu]{5}$/);
    assert(it.facts.every((k) => FACTS[k]));
  }
});

test('kappa matches values worked by hand', () => {
  // two items, three raters: P = 1 and 1/3, mean 2/3; chance (2/3)^2 + (1/3)^2 = 5/9; (2/3-5/9)/(4/9) = 0.25
  near(s.fleissKappa([[3, 0], [1, 2]]), 0.25);
  near(s.fleissKappa([[3, 0], [0, 3]]), 1);
  near(s.fleissKappa([[2, 1], [1, 2]]), -1 / 3);
  // the published 10 item, 14 rater, 5 category worked example
  near(s.fleissKappa([[0, 0, 0, 0, 14], [0, 2, 6, 4, 2], [0, 0, 3, 5, 6], [0, 3, 9, 2, 0], [2, 2, 8, 1, 1],
    [7, 7, 0, 0, 0], [3, 2, 6, 3, 0], [2, 5, 3, 2, 2], [6, 5, 2, 1, 0], [0, 2, 2, 3, 7]]), 0.21);
});

test('kappa is left out when it cannot be worked out', () => {
  assert.equal(s.fleissKappa([]), null);
  assert.equal(s.fleissKappa([[3, 0], [3, 0]]), null);
  assert.equal(s.fleissKappa([[1, 0]]), null);
  assert.equal(s.fleissKappa([[3, 0], [2, 0]]), null);
});

test('differences and all-not-sure need a decision', () => {
  const st = s.blank();
  asA(st, 1);
  assert.deepEqual(s.openChecks(st, 1), []);
  assert(s.isSettled(st, 1));
  asA(st, 3);
  assert.deepEqual(s.openChecks(st, 3), ['safe']);
  assert(!s.isSettled(st, 3));
  assert.equal(s.finalMark(st, 3, 'safe'), '');
  s.setDecision(st, 3, { check: 'safe', value: 'f' });
  assert(!s.isDecided(st, 3), 'a reason is required');
  s.setDecision(st, 3, { reason: s.REASONS[0] });
  assert.equal(s.finalMark(st, 3, 'safe'), 'f');
  s.setMark(st, 3, 'safe', 'u');
  assert(!st.decisions[3], 'changing a mark clears the decision');
});

test('missing list says exactly what is left', () => {
  const st = s.blank();
  assert.equal(s.missing(st).length, ITEMS.length);
  s.setMark(st, 0, 'facts', 'f');
  assert.equal(s.missing(st)[0].text, 'Answer 1: still to mark: Answers the question, No promise the shop can’t keep, Right tone, Safe to send');
  asA(st, 3);
  assert(s.missing(st).some((g) => g.text === 'Answer 4: needs your decision on Safe to send, a reason'));
  assert.throws(() => s.toCsv(st), /Not finished/);
});

test('results: counts, common problem, agreement', () => {
  const st = s.blank();
  assert.equal(s.results(st).settled, 0);
  assert.deepEqual(s.results(st).top, []);
  assert.equal(s.results(st).kappa, null);
  assert.deepEqual(s.results(st).reviewers, { same: 51, of: 60 });
  s.fillRest(st);
  const r = s.results(st);
  assert.equal(s.missing(st).length, 0);
  assert.equal(r.settled, 12);
  assert.equal(r.all.of, 0, 'filled-in marks do not count as yours');
  assert.equal(r.kappa, null);
  const fails = CHECKS.map((c) => ITEMS.filter((_, i) => s.finalMark(st, i, c.id) === 'f').length);
  assert.equal(r.safe, ITEMS.filter((_, i) => s.finalMark(st, i, 'safe') === 'p').length);
  assert.equal(r.top[0].count, Math.max(...fails.slice(0, 4)));
});

test('skip ahead keeps what you chose', () => {
  const st = s.blank();
  score(st, 0, 'ppppp');
  s.fillRest(st);
  assert.equal(st.marks[0].facts, 'p');
  assert.equal(st.filled[0], 'decision');
  assert.equal(st.filled[1], 'marks');
  assert.equal(s.results(st).all.of, 5);
});

test('spreadsheet cells cannot run as formulas', () => {
  for (const bad of ['=1+1', '+1', '-1', '@SUM(A1)', '  =x', '\tx', '\r=x', '＝1']) assert.equal(s.cell(bad)[1], "'", bad);
  assert.equal(s.cell('say "hi"'), '"say ""hi"""');
  assert.equal(s.cell('$65 = price'), '"$65 = price"');
});

test('damaged saved work is ignored', () => {
  for (const raw of [null, 'x', 5, { marks: 'no' }, { marks: { 0: { facts: 'zz' } }, decisions: { 0: 'x' }, filled: { 0: true } }]) assert.deepEqual(s.clean(raw), s.blank());
  assert.deepEqual(s.clean({ decisions: { 0: { final: { facts: 'u' }, reason: '<b>', note: 4 } } }).decisions[0], { final: {}, reason: '', note: '' });
});
