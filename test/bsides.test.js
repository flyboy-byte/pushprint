import test from 'node:test';
import assert from 'node:assert/strict';
import {moments, opening} from '../public/bsides.js';
import {lines, say, types} from '../public/words.js';

const commit = (date, title) => ({date, title, sha: date});
const tracks = [{projects: [{name: 'a/b', count: 3, commits: [
  commit('2026-01-01T10:00:00Z', 'Merge branch main'), commit('2026-01-02T10:00:00Z', 'Start the thing'), commit('2026-03-01T10:00:00Z', 'Later'),
]}]}];

test('moments describe the opening commit, the comeback, the signature day and the milestone', () => {
  const days = {'2026-01-02': 1, '2026-01-09': 2, '2026-03-06': 120};
  const cards = Object.fromEntries(moments({days, tracks}).map(card => [card.id, card]));
  assert.equal(cards.opener.headline, 'Start the thing');
  assert.deepEqual(cards.opener.rows, [['Pressed', 'Jan 2'], ['Repository', 'a/b']]);
  assert.equal(cards.comeback.headline, 'Back on Mar 6.');
  assert.equal(cards.comeback.big, '55');
  assert.equal(cards.weekday.headline, 'Fridays.');
  assert.equal(cards.volume.headline, 'March was loud.');
  assert.equal(cards.week.headline, 'Week of Mar 2');
  assert.equal(cards.day.single, 120);
  assert.equal(cards.opened, undefined);
  assert.equal(cards.streak, undefined);
  assert.equal(cards.rotation.headline, 'b');
  assert.equal(cards.milestone.headline, '100 commits.');
  assert.equal(cards.grooves.headline, '3 days.');
});

test('cards with nothing to say are left out', () => {
  assert.deepEqual(moments({days: {}, tracks: []}), []);
  const ids = moments({days: {'2026-05-04': 1}, tracks: []}).map(card => card.id);
  assert.deepEqual(ids, ['volume', 'week', 'day', 'weekday', 'grooves', 'type']);
  assert.equal(opening([]), undefined);
});

test('wording grows with the year and stays the same for one person', () => {
  for (const id of Object.keys(lines)) {
    for (const [from] of lines[id]) {
      assert.equal(say(id, from, 'alex'), say(id, from, 'alex'));
      assert.ok(say(id, from, 'alex').length < 60, id);
    }
  }
  assert.notEqual(say('streak', 3, 'alex'), say('streak', 120, 'alex'));
});

test('every year gets a listener type', () => {
  const facts = {activeDays: 200, streak: 40, topShare: 90, weekendShare: 10, gap: 3, repos: 2, monthShare: 10};
  assert.deepEqual(types.filter(type => type.test(facts)).map(type => type.name).slice(0, 2), ['The Marathon', 'One-Hit Wonder']);
  assert.equal(moments({days: {'2026-05-04': 1}, tracks: []}).at(-1).headline, 'Limited Pressing.');
});
