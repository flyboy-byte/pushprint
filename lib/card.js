import { publicPullRequestCount } from '../public/github-recap.js';

const escape = value => String(value).replace(/[&<>"']/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[character]);
const format = value => value.toLocaleString('en-US');

// Only visibility-filtered REST counts belong on the public widgets. Profile
// aggregates can reflect the credential's access or the user's visibility settings.
export async function publicWidgetFigures(github, login, year, token) {
  if (!token) return null;
  const range = year + '-01-01..' + year + '-12-31';
  const base = 'author:' + login + ' is:public ';
  const count = async (endpoint, qualifiers) => {
    try {
      const query = new URLSearchParams({q: base + qualifiers, per_page: '1'});
      const result = await github('/search/' + endpoint + '?' + query, token);
      return !result.incomplete_results && Number.isSafeInteger(result.total_count) && result.total_count >= 0
        ? result.total_count : null;
    } catch {
      return null;
    }
  };
  const [commitMatches, prs] = await Promise.all([
    count('commits', 'author-date:' + range),
    publicPullRequestCount(github, login, year, token),
  ]);
  return commitMatches == null && prs == null ? null : {commitMatches, prs};
}

export function renderBadge({login, year, prs}) {
  const label = prs == null ? 'PUSHPRINT / PUBLIC MIX' : year + ' / ' + format(prs) + ' PUBLIC PRS';
  const width = Math.max(215, 100 + login.length * 7, 60 + label.length * 6);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="40" role="img" aria-label="Play @${escape(login)}'s Pushprint mix">
  <title>Play @${escape(login)}'s Pushprint mix</title>
  <rect width="${width}" height="40" rx="8" fill="#19171d"/>
  <rect x="1" y="1" width="38" height="38" rx="7" fill="#ddf681"/>
  <circle cx="20" cy="20" r="11" fill="none" stroke="#19171d" stroke-width="2"/>
  <circle cx="20" cy="20" r="3" fill="#19171d"/>
  <text x="50" y="16" fill="#c8b7fa" font-family="monospace" font-size="9" font-weight="bold">${label}</text>
  <text x="50" y="30" fill="#fff" font-family="sans-serif" font-size="13" font-weight="bold">@${escape(login)}</text>
</svg>
`;
}
