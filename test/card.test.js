import test from 'node:test';
import assert from 'node:assert/strict';
import {publicWidgetFigures, renderBadge, renderCard} from '../lib/card.js';

test('the cover is self-contained in both themes and escapes the login', () => {
  const info = {login: 'a<b', year: 2026, figures: {commitMatches: 1234, prs: 50}};
  for (const theme of ['dark', 'light']) {
    const svg = renderCard(info, {theme, cover: 'dGVzdA=='});
    assert.match(svg, new RegExp(theme === 'dark' ? '#19171d' : '#f8f7f2'));
    assert.match(svg, /data:image\/webp;base64,dGVzdA==/);
    assert.match(svg, /1,234/);
    assert.match(svg, /a&lt;b/);
    assert.doesNotMatch(svg, /<script|href="https?:/);
  }
});

test('unavailable counts stay blank and legitimate zeroes render', () => {
  const empty = renderCard({login: 'alex', year: 2026, figures: null});
  assert.match(empty, /PRESS PLAY TO EXPLORE/);
  assert.doesNotMatch(empty, /COMMIT MATCHES|NaN|undefined/);
  const zero = renderCard({login: 'alex', year: 2026, figures: {prs: 0}});
  assert.match(zero, />0</);
  assert.match(zero, /PUBLIC PRS OPENED/);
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
