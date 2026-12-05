import test from 'node:test';
import assert from 'node:assert/strict';
import {publicWidgetFigures, renderBadge} from '../lib/card.js';
import {cardStyles, profileCard, summarize} from '../public/profile-cards.js';

const mix = {commits: 1234, prs: 50, days: {'2026-01-05': 1000, '2026-01-06': 234},
  tracks: [{projects: [{name: 'alex/<tool>', count: 1234}]}]};

test('every card style is self-contained in both themes and escapes names', () => {
  const summary = summarize(mix);
  assert.equal(summary.streak, 2);
  assert.equal(summary.months[0], 1234);
  for (const [style] of cardStyles) {
    for (const theme of ['dark', 'light']) {
      const svg = profileCard({login: 'a<b', year: 2026, summary}, {style, theme, cover: 'dGVzdA=='});
      assert.match(svg, new RegExp(theme === 'dark' ? '#19171d' : '#f8f7f2'));
      assert.match(svg, /a&lt;b/);
      assert.doesNotMatch(svg, /<script|href="https?:|<tool>|NaN|undefined|Infinity/);
    }
  }
  assert.match(profileCard({login: 'alex', year: 2026, summary}), /1,234/);
});

test('empty years and missing figures render without made-up numbers', () => {
  const none = profileCard({login: 'alex', year: 2026, summary: null});
  assert.match(none, /PRESS PLAY TO EXPLORE/);
  assert.match(profileCard({login: 'alex', year: 2026, summary: null, building: true}), /Pressing this record/);
  for (const [style] of cardStyles) {
    const empty = profileCard({login: 'alex', year: 2026, summary: summarize({commits: 0, prs: null, days: {}, tracks: []})}, {style});
    assert.doesNotMatch(empty, /NaN|undefined|Infinity/);
  }
  assert.match(renderBadge({login: 'alex', year: 2026, prs: 1234}), /2026 \/ 1,234 PUBLIC PRS/);
});

test('widgets only query visibility-filtered REST counts and omit incomplete totals', async () => {
  const api = async path => {
    const url = new URL(path, 'https://api.github.com');
    assert.match(url.searchParams.get('q'), /author:alex is:public /);
    if (url.pathname === '/search/commits') return {total_count: 9000, incomplete_results: true};
    assert.equal(url.pathname, '/search/issues');
    assert.match(url.searchParams.get('q'), /is:pr created:2026/);
    return {total_count: 5};
  };
  assert.deepEqual(await publicWidgetFigures(api, 'alex', 2026, 'token'), {commitMatches: null, prs: 5});
});
