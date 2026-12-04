import test from 'node:test';
import assert from 'node:assert/strict';
import {renderBadge, renderCard, summarize} from '../lib/card.js';

const figures = {total: 1234, days: {'2026-01-01': 2, '2026-01-02': 3, '2026-03-05': 9}, repositories: [{name: 'a/<b>&', count: 2}]};

test('card summarizes the calendar and escapes names', () => {
  assert.deepEqual(summarize(figures.days).streak, 2);
  const svg = renderCard({login: 'alex', year: 2026, figures});
  assert.match(svg, /1,234/);
  assert.match(svg, /a\/&lt;b&gt;&amp;/);
  assert.doesNotMatch(svg, /<script|href=/);
});

test('an empty year still renders', () => {
  assert.doesNotMatch(renderCard({login: 'alex', year: 2026, figures: {total: 0, days: {}, repositories: []}}), /NaN|undefined/);
});

test('placeholder card and badge escape the login and show no numbers', () => {
  const card = renderCard({login: 'a<b', year: 2026, figures: null});
  assert.match(card, /a&lt;b/);
  assert.doesNotMatch(card, /CONTRIBUTIONS|NaN|undefined/);
  assert.match(renderBadge({login: 'alex', year: 2026, total: 1234}), /2026 \/ 1,234 CONTRIBUTIONS/);
  assert.match(renderBadge({login: 'alex', year: 2026, total: null}), /PUBLIC MIX/);
});
