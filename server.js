import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseSources, recap } from './public/github-recap.js';

const currentYear = new Date().getUTCFullYear();
const cache = new Map();
const sessions = new Map();
const states = new Map();
const appId = process.env.GITHUB_APP_CLIENT_ID;
const appSecret = process.env.GITHUB_APP_CLIENT_SECRET;
const callback = process.env.GITHUB_REDIRECT_URI;
const callbackUrl = callback ? new URL(callback) : null;
if (callbackUrl && (callbackUrl.pathname !== '/auth/callback' || callbackUrl.username || callbackUrl.password ||
    callbackUrl.search || callbackUrl.hash ||
    (callbackUrl.protocol !== 'https:' && !(callbackUrl.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(callbackUrl.hostname))))) {
  throw new Error('GITHUB_REDIRECT_URI must be an HTTPS /auth/callback URL or a localhost callback.');
}
const oauthId = appId || process.env.GITHUB_CLIENT_ID;
const oauthSecret = appId ? appSecret : process.env.GITHUB_CLIENT_SECRET;
const oauthReady = Boolean(oauthId && oauthSecret && (!appId || callback));
const owner = (process.env.PUSHPRINT_OWNER || 'flyboy-byte').toLowerCase();
const sessionMaxAge = 8 * 3600;
const privateLimit = 12;
const nonce = () => randomBytes(32).toString('hex');
const cookie = (key, value, age) => key + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age
  + (callback?.startsWith('https:') ? '; Secure' : '');
function cleanup(map) {
  for (const [key, item] of map) if (item.expires < Date.now()) map.delete(key);
}

const usernamePattern = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
const assets = new Map([
  ['/beat.mp3', 'audio/mpeg'], ['/cover.webp', 'image/webp'], ['/app.js', 'text/javascript'], ['/github-recap.js', 'text/javascript'], ['/style.css', 'text/css'],
  ['/space.woff2', 'font/woff2'], ['/mono.woff2', 'font/woff2'],
]);

async function github(path, token = process.env.GITHUB_TOKEN, options = {}) {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'Pushprint' };
  if (token) headers.Authorization = 'Bearer ' + token;
  const response = await fetch('https://api.github.com' + path, { headers, redirect: 'error', signal: AbortSignal.timeout(12000), ...options });
  if (!response.ok) {
    const messages = {
      401: 'Your GitHub connection has expired. Sign in again.',
      409: 'That GitHub repository is empty.',
      404: 'That GitHub profile could not be found.',
      403: 'GitHub is limiting requests. Try again in a few minutes or explore the sample recap.',
      429: 'GitHub is limiting requests. Try again in a few minutes or explore the sample recap.',
    };
    throw Object.assign(new Error(messages[response.status] || 'GitHub could not load this recap. Try again shortly.'), { status: messages[response.status] ? response.status : 502 });
  }
  return response.json();
}


async function appPrivateSources(token) {
  const repos = new Map();
  const installations = [];
  for (let page = 1; ; page++) {
    const data = await github('/user/installations?per_page=100&page=' + page, token);
    installations.push(...data.installations);
    if (installations.length >= data.total_count || data.installations.length < 100) break;
  }
  for (const installation of installations) {
    if (installation.suspended_at || !['read', 'write'].includes(installation.permissions?.contents)) continue;
    for (let page = 1; ; page++) {
      const data = await github('/user/installations/' + installation.id + '/repositories?per_page=100&page=' + page, token);
      for (const repo of data.repositories) {
        if (repo.private !== true) continue;
        const name = repo.full_name;
        repos.set(name.toLowerCase(), {name, private: true, pushed: repo.pushed_at || ''});
      }
      if (page * 100 >= data.total_count || data.repositories.length < 100) break;
    }
  }
  return [...repos.values()].sort((a, b) => b.pushed.localeCompare(a.pushed) || a.name.localeCompare(b.name))
    .slice(0, privateLimit);
}


createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const cookies = new Map((request.headers.cookie || '').split(/; */).map(value => value.split('=')));
  const sessionKey = cookies.get('pushprint');
  const session = sessions.get(sessionKey);
  const viewer = session?.expires > Date.now() ? session : null;
  const privateAvailable = !!viewer && viewer.githubApp && viewer.user.login.toLowerCase() === owner;
  if (url.pathname === '/api/session') {
    response.setHeader('Cache-Control', 'no-store');
    response.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({configured: oauthReady, privateAvailable: !!privateAvailable, user: viewer?.user || null}));
    return;
  }
  if (url.pathname === '/auth/login' && oauthReady) {
    cleanup(states);
    const state = nonce();
    const verifier = nonce();
    states.set(state, {verifier, expires: Date.now() + 600000});
    const params = new URLSearchParams({
      client_id: oauthId, state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    if (!appId) params.set('scope', 'read:user');
    if (callback) params.set('redirect_uri', callback);
    response.setHeader('Cache-Control', 'no-store');
    response.writeHead(302, {Location: 'https://github.com/login/oauth/authorize?' + params, 'Set-Cookie': cookie('pushprint_state', state, 600)}).end();
    return;
  }
  if (url.pathname === '/auth/callback' && oauthReady) {
    response.setHeader('Cache-Control', 'no-store');
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const pending = states.get(state);
    try {
      if (!code || !pending || pending.expires < Date.now() || state !== cookies.get('pushprint_state')) throw new Error('Invalid OAuth callback');
      states.delete(state);
      const params = new URLSearchParams({client_id: oauthId, client_secret: oauthSecret, code, code_verifier: pending.verifier});
      if (callback) params.set('redirect_uri', callback);
      const exchange = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST', body: params, headers: {Accept: 'application/json'},
        redirect: 'error', signal: AbortSignal.timeout(12000),
      });
      const {access_token: token, expires_in: expiresIn} = await exchange.json();
      if (!exchange.ok || typeof token !== 'string' || (appId && !token.startsWith('ghu_'))) throw new Error('GitHub authorization failed');
      const user = await github('/user', token);
      cleanup(sessions);
      sessions.delete(sessionKey);
      const key = nonce();
      const maxAge = Number.isFinite(expiresIn) && expiresIn > 0 ? Math.min(expiresIn, sessionMaxAge) : sessionMaxAge;
      sessions.set(key, {user: {login: user.login}, token, githubApp: !!appId, expires: Date.now() + maxAge * 1000});
      response.writeHead(302, {Location: '/?connected=1', 'Set-Cookie': [cookie('pushprint', key, maxAge), cookie('pushprint_state', '', 0)]}).end();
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
  if (url.pathname === '/api/private') {
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    if (!privateAvailable) {
      response.writeHead(403).end(JSON.stringify({error: 'Private mixes are available only to the signed-in owner.'}));
      return;
    }
    if (request.method === 'POST' && request.headers.origin && request.headers.origin !== callbackUrl?.origin) {
      response.writeHead(403).end(JSON.stringify({error: 'Open Pushprint before requesting a private mix.'}));
      return;
    }
    if (request.method !== 'GET' && request.method !== 'POST') {
      response.writeHead(405, {Allow: 'GET, POST'}).end();
      return;
    }
    const year = Number(url.searchParams.get('year'));
    if (request.method === 'POST' && (!Number.isInteger(year) || year < 2008 || year > currentYear)) {
      response.writeHead(400).end(JSON.stringify({error: 'Enter a valid recap year.'}));
      return;
    }
    try {
      const sources = await appPrivateSources(viewer.token);
      if (request.method === 'GET' || !sources.length) {
        response.end(JSON.stringify({count: sources.length}));
      } else {
        const result = await recap(github, viewer.user.login, year, viewer.token, sources);
        if (sessions.get(sessionKey) !== viewer || viewer.expires <= Date.now()) {
          response.writeHead(401).end(JSON.stringify({error: 'Your GitHub connection has expired. Sign in again.'}));
          return;
        }
        response.end(JSON.stringify(result));
      }
    } catch (error) {
      response.writeHead(error.status || 502).end(JSON.stringify({
        error: error.status ? error.message : 'GitHub could not load your private repositories.',
      }));
    }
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
    const rawSources = url.searchParams.get('sources') || '';
    let key;
    try {
      const sources = parseSources(rawSources);
      key = JSON.stringify([username.toLowerCase(), year, viewer ? sessionKey : 'public', sources]);
      let entry = cache.get(key);
      if (!entry || entry.expires < Date.now()) {
        if (cache.size >= 100) cache.delete(cache.keys().next().value);
        entry = {expires: Date.now() + 300000, data: recap(github, username, year, viewer?.token || process.env.GITHUB_TOKEN, sources)};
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
    let body = await readFile(new URL('./public' + file, import.meta.url));
    if (type === 'text/html') {
      body = body.toString().replace('<head>', '<head><base href="/"><meta name="pushprint-mode" content="server">');
    }
    response.writeHead(200, {'Content-Type': type + (/^(audio|font|image)\//.test(type) ? '' : '; charset=utf-8')}).end(body);
  } catch {
    response.writeHead(500).end('Could not load app');
  }
}).listen(process.env.PORT || 3000, '0.0.0.0');
