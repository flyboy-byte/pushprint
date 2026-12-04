import test from 'node:test';
import assert from 'node:assert/strict';
import {renderCard, summarize} from '../scripts/card.js';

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
