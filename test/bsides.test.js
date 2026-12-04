import test from 'node:test';
import assert from 'node:assert/strict';
import {bsides, opening} from '../public/bsides.js';

const commit = (date, title) => ({date, title, sha: date});
const tracks = [{projects: [{name: 'a/b', count: 3, commits: [
  commit('2026-01-01T10:00:00Z', 'Merge branch main'), commit('2026-01-02T10:00:00Z', 'Start the thing'), commit('2026-03-01T10:00:00Z', 'Later'),
]}]}];

test('B-sides describe the opening commit, the comeback, the signature day and the milestone', () => {
  const days = {'2026-01-02': 1, '2026-01-09': 2, '2026-03-06': 120};
  const cards = Object.fromEntries(bsides({days, tracks}).map(card => [card.id, card]));
  assert.equal(cards.opener.headline, 'Start the thing');
  assert.deepEqual(cards.opener.rows, [['Pressed', 'Jan 2'], ['Repository', 'a/b']]);
  assert.equal(cards.comeback.headline, 'Back on Mar 6.');
  assert.equal(cards.comeback.big, '55');
  assert.equal(cards.weekday.headline, 'Fridays.');
  assert.equal(cards.week.headline, 'Week of Mar 2');
  assert.equal(cards.milestone.headline, '100 commits.');
  assert.equal(cards.grooves.headline, '3 days.');
});

test('cards with nothing to say are left out', () => {
  assert.deepEqual(bsides({days: {}, tracks: []}), []);
  const ids = bsides({days: {'2026-05-04': 1}, tracks: []}).map(card => card.id);
  assert.deepEqual(ids, ['week', 'weekday', 'grooves']);
  assert.equal(opening([]), undefined);
});
