import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const currentYear = new Date().getUTCFullYear();
const cache = new Map();
const sessions = new Map();
const states = new Map();
const oauthId = process.env.GITHUB_CLIENT_ID;
const oauthSecret = process.env.GITHUB_CLIENT_SECRET;
const oauthReady = Boolean(oauthId && oauthSecret);
const nonce = () => randomBytes(32).toString('hex');
const cookie = (key, value, age) => key + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age
  + (process.env.GITHUB_REDIRECT_URI?.startsWith('https:') ? '; Secure' : '');
function cleanup(map) {
  for (const [key, item] of map) if (item.expires < Date.now()) map.delete(key);
}

const usernamePattern = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const assets = new Map([
  ['/cover.webp', 'image/webp'], ['/app.js', 'text/javascript'], ['/style.css', 'text/css'],
  ['/space.woff2', 'font/woff2'], ['/mono.woff2', 'font/woff2'],
]);

async function github(path, token = process.env.GITHUB_TOKEN, options = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'Pushprint' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch('https://api.github.com' + path, { headers, signal: AbortSignal.timeout(12000), ...options });
  if (!response.ok) {
    const messages = {
      404: 'That GitHub profile could not be found.',
      403: 'GitHub is limiting requests. Try again in a few minutes or explore the sample recap.',
      429: 'GitHub is limiting requests. Try again in a few minutes or explore the sample recap.',
    };
    throw Object.assign(new Error(messages[response.status] || 'GitHub could not load this recap. Try again shortly.'), { status: messages[response.status] ? response.status : 502 });
  }
  return response.json();
}

function search(kind, query, page = 1, size = 100, token) {
  return github('/search/' + kind + '?' + new URLSearchParams({q: query, per_page: size, page, ...(kind === 'commits' ? {sort: 'author-date', order: 'asc'} : {})}), token);
}

const searchPageSize = 100;
const searchResultLimit = 1000;

async function collectCommits(login, year, first, token) {
  const commits = [...first.items];
  let limited = first.incomplete_results;
  let requestsLeft = 23;
  const query = (from, to) => 'author:' + login + ' author-date:' + from + '..' + to + ' is:public';
  const fetchWindow = (window, page) => search('commits', query(window.from, window.to), page, searchPageSize, token);
  const isoDate = time => new Date(time).toISOString().slice(0, 10);
  const monthStart = month => Date.UTC(year, month, 1);
  const window = (start, end) => ({from: isoDate(monthStart(start)), to: isoDate(monthStart(end) - 1), start, end});
  let windows = [{...window(0, 12), result: first}];

  // Keep date windows disjoint. Retain parent results as a fallback if a narrower search fails.
  if (first.total_count > searchResultLimit) {
    const quarters = [0, 3, 6, 9].map(start => window(start, start + 3));
    const load = async ranges => {
      requestsLeft -= ranges.length;
      const results = await Promise.allSettled(ranges.map(range => fetchWindow(range, 1)));
      return results.flatMap((result, index) => {
        if (result.status === 'rejected') {
          limited = true;
          return [];
        }
        commits.push(...result.value.items);
        limited ||= result.value.incomplete_results;
        return [{...ranges[index], result: result.value}];
      });
    };
    windows = await load(quarters);
    const dense = windows.filter(range => range.result.total_count > searchResultLimit);
    for (const range of dense) {
      const months = [range.start, range.start + 1, range.start + 2].map(start => window(start, start + 1));
      const narrower = await load(months);
      if (narrower.length === months.length) {
        windows.splice(windows.indexOf(range), 1, ...narrower);
      }
    }
  }

  // Fetch one additional page per window per round so late quarters get coverage too.
  for (let page = 2; page <= searchResultLimit / searchPageSize; page++) {
    const pending = windows.filter(range => range.result.total_count > (page - 1) * searchPageSize);
    if (!pending.length) break;
    if (pending.length > requestsLeft) limited = true;
    const scheduled = pending.slice(0, requestsLeft);
    requestsLeft -= scheduled.length;
    for (let index = 0; index < scheduled.length; index += 3) {
      const batch = await Promise.allSettled(scheduled.slice(index, index + 3).map(range => fetchWindow(range, page)));
      for (const result of batch) {
        if (result.status === 'rejected') {
          limited = true;
        } else {
          commits.push(...result.value.items);
          limited ||= result.value.incomplete_results;
        }
      }
      if (batch.some(result => result.status === 'rejected' && [403, 429].includes(result.reason?.status))) {
        return {commits, limited: true};
      }
    }
    if (!requestsLeft) break;
  }
  return {commits, limited};
}

async function recap(username, year, token) {
  const user = await github('/users/' + username, token);
  const range = year + '-01-01..' + year + '-12-31';
  const query = 'author:' + user.login + ' author-date:' + range + ' is:public';
  const [first, pulls, repos] = await Promise.all([
    search('commits', query, 1, 100, token),
    search('issues', 'author:' + user.login + ' is:pr is:public created:' + range, 1, 1, token).catch(() => null),
    github('/users/' + user.login + '/repos?sort=pushed&per_page=100', token).catch(() => []),
  ]);
  const {commits, limited} = await collectCommits(user.login, year, first, token);
  const days = {};
  const matches = new Set();
  const unique = new Map();
  const repoPreference = repo => Number(!repo.fork) * 2 + Number(repo.full_name.toLowerCase().startsWith(user.login.toLowerCase() + '/'));
  for (const item of commits) {
    const date = item.commit.author.date?.slice(0, 10);
    if (!date?.startsWith(year + '-')) continue;
    matches.add(item.repository.full_name + ':' + item.sha);
    const previous = unique.get(item.sha);
    if (!previous || repoPreference(item.repository) > repoPreference(previous.repository)) unique.set(item.sha, item);
  }
  const sample = [...unique.values()];
  for (const item of sample) {
    const date = item.commit.author.date.slice(0, 10);
    days[date] = (days[date] || 0) + 1;
  }
  const sampleCount = Math.min(8, sample.length);
  const details = await Promise.allSettled(Array.from({length: sampleCount}, (_, index) => {
    const item = sample[Math.floor((index + 0.5) * sample.length / sampleCount)];
    return github('/repos/' + item.repository.full_name + '/commits/' + item.sha, token);
  }));
  const sizes = [0, 0, 0];
  for (const detail of details) {
    if (detail.status !== 'fulfilled' || !detail.value.stats) continue;
    const lines = detail.value.stats.total;
    sizes[lines < 50 ? 0 : lines < 250 ? 1 : 2]++;
  }
  const repoNames = new Set(sample.map(item => item.repository.full_name));
  const languages = {};
  for (const repo of repos) {
    if (!repo.fork && repoNames.has(repo.full_name) && repo.language) {
      languages[repo.language] = (languages[repo.language] || 0) + 1;
    }
  }
  const quarters = Array.from({length: 4}, () => new Map());
  for (const item of sample) {
    const title = item.repository.full_name;
    const date = item.commit.author.date;
    const projects = quarters[Math.floor((Number(date.slice(5, 7)) - 1) / 3)];
    if (!projects.has(title)) projects.set(title, {name: title, count: 0, commits: []});
    const project = projects.get(title);
    project.count++;
    project.commits.push({date, title: item.commit.message.split('\n', 1)[0].slice(0, 180), sha: item.sha});
  }
  const tracks = quarters.map(projects => {
    const ranked = [...projects.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
    return {
      total: ranked.reduce((sum, project) => sum + project.count, 0),
      projects: ranked.map(project => ({
        ...project, commits: project.commits.sort((a, b) => b.date.localeCompare(a.date)),
      })),
    };
  });
  return {
    tracks, username: user.login, name: user.name || user.login, avatar: user.avatar_url, year,
    commits: unique.size, searchMatches: first.total_count, prs: pulls?.total_count ?? null, reviews: null,
    days, languages, sizes, scannedMatches: matches.size, repositoryCount: repoNames.size,
    limited: Boolean(limited || matches.size < first.total_count),
  };
}

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const cookies = new Map((request.headers.cookie || '').split(/; */).map(value => value.split('=')));
  const sessionKey = cookies.get('pushprint');
  const session = sessions.get(sessionKey);
  const viewer = session?.expires > Date.now() ? session : null;
  if (url.pathname === '/api/session') {
    response.setHeader('Cache-Control', 'no-store');
    response.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({configured: oauthReady, user: viewer?.user || null}));
    return;
  }
  if (url.pathname === '/auth/login' && oauthReady) {
    cleanup(states);
    const state = nonce();
    states.set(state, {expires: Date.now() + 600000});
    const params = new URLSearchParams({client_id: oauthId, scope: 'read:user', state});
    if (process.env.GITHUB_REDIRECT_URI) params.set('redirect_uri', process.env.GITHUB_REDIRECT_URI);
    response.writeHead(302, {Location: 'https://github.com/login/oauth/authorize?' + params, 'Set-Cookie': cookie('pushprint_state', state, 600)}).end();
    return;
  }
  if (url.pathname === '/auth/callback' && oauthReady) {
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const pending = states.get(state);
    try {
      if (!code || !pending || pending.expires < Date.now() || state !== cookies.get('pushprint_state')) throw new Error('Invalid OAuth callback');
      states.delete(state);
      const params = new URLSearchParams({client_id: oauthId, client_secret: oauthSecret, code});
      if (process.env.GITHUB_REDIRECT_URI) params.set('redirect_uri', process.env.GITHUB_REDIRECT_URI);
      const exchange = await fetch('https://github.com/login/oauth/access_token', {method:'POST', body:params, headers:{Accept:'application/json'}, signal:AbortSignal.timeout(12000)});
      const {access_token: token} = await exchange.json();
      if (!token) throw new Error('GitHub authorization failed');
      const user = await github('/user', token);
      cleanup(sessions);
      const key = nonce();
      sessions.set(key, {user: {login: user.login, avatar: user.avatar_url}, token, expires: Date.now() + 8 * 3600000});
      response.writeHead(302, {Location: '/?connected=1', 'Set-Cookie': [cookie('pushprint', key, 28800), cookie('pushprint_state', '', 0)]}).end();
    } catch {
      response.writeHead(302, {Location: '/?connection=failed', 'Set-Cookie': cookie('pushprint_state', '', 0)}).end();
    }
    return;
  }
  if (url.pathname === '/auth/logout' && request.method === 'POST') {
    sessions.delete(sessionKey);
    response.writeHead(204, {'Set-Cookie': cookie('pushprint', '', 0)}).end();
    return;
  }
  if (url.pathname === '/api/recap') {
    const username = url.searchParams.get('username') || '';
    const year = Number(url.searchParams.get('year'));
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (!usernamePattern.test(username) || !Number.isInteger(year) || year < 2008 || year > currentYear) {
      response.writeHead(400).end(JSON.stringify({error: 'Enter a valid GitHub username and year.'}));
      return;
    }
    const key = username.toLowerCase() + ':' + year + ':' + (viewer ? sessionKey : 'public');
    try {
      let entry = cache.get(key);
      if (!entry || entry.expires < Date.now()) {
        if (cache.size >= 100) cache.delete(cache.keys().next().value);
        entry = {expires: Date.now() + 300000, data: recap(username, year, viewer?.token)};
        cache.set(key, entry);
      }
      response.end(JSON.stringify(await entry.data));
    } catch (error) {
      cache.delete(key);
      response.writeHead(error.status || 502).end(JSON.stringify({error: error.status ? error.message : 'GitHub could not be reached. Try again or explore the sample recap.'}));
    }
    return;
  }
  const entry = assets.has(url.pathname) ? [url.pathname, assets.get(url.pathname)]
    : /^\/(?:recap\/[a-z\d-]+\/?)?$/i.test(url.pathname) ? ['/index.html', 'text/html'] : null;
  if (!entry) {
    response.writeHead(404).end('Not found');
    return;
  }
  try {
    const [file, type] = entry;
    const body = await readFile(new URL('./public' + file, import.meta.url));
    response.writeHead(200, {'Content-Type': type + (/^(font|image)\//.test(type) ? '' : '; charset=utf-8')}).end(body);
  } catch {
    response.writeHead(500).end('Could not load app');
  }
}).listen(process.env.PORT || 3000, '0.0.0.0');
