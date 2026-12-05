import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { parseSources, recap } from './public/github-recap.js';
import { publicWidgetFigures, renderBadge } from './lib/card.js';
import { profileCard, summarize } from './public/profile-cards.js';

const currentYear = new Date().getUTCFullYear();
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
const privateLimit = 50;
// 'owner' keeps private mixes to PUSHPRINT_OWNER. 'anyone' lets each GitHub App user play only their own.
const openToAll = process.env.PUSHPRINT_PRIVATE === 'anyone';
const host = process.env.HOST || '127.0.0.1';
const secure = Boolean(callback?.startsWith('https:'));
// __Host- stops a sibling subdomain from planting these cookies; browsers require Secure for it.
const prefix = secure ? '__Host-' : '';
const sessionCookie = prefix + 'pushprint';
const stateCookie = prefix + 'pushprint_state';
const maxPending = 500;
const maxSessions = 500;
// Public install page of the GitHub App, so a signed-in visitor can pick or change repos.
const appSlug = /^[a-z\d-]{1,100}$/i.test(process.env.GITHUB_APP_SLUG || '') ? process.env.GITHUB_APP_SLUG : '';
const installUrl = appSlug ? 'https://github.com/apps/' + appSlug + '/installations/new' : null;
const usernamePattern = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/i;
// Card figures are public data read with the server's token: cached, and GitHub lookups capped per minute.
const figureCache = new Map();
// Full mixes. Signed-in entries are keyed by session, so nobody sees another's cache.
const mixCache = new Map();
const maxMixes = 100;
const publicBuildsPerHour = 40;
let publicBuilds = {start: 0, used: 0};
let activePublic = 0;
let activeMixes = 0;
const maxFigures = 2000;
// Cards keep only a small summary per account. They build one at a time, on their own hourly budget,
// so image requests cannot use up the visitors' share.
const summaries = new Map();
const cardBuildsPerHour = 20;
const cardWait = Number(process.env.PUSHPRINT_CARD_WAIT_MS) || 3000;
let cardBuilds = {start: 0, used: 0};
let cardBuilding = false;
const lookupsPerMinute = 12;
let lookupWindow = {start: 0, used: 0};
const fonts = {
  space: (await readFile(new URL('./public/space.woff2', import.meta.url))).toString('base64'),
  mono: (await readFile(new URL('./public/mono.woff2', import.meta.url))).toString('base64'),
};
const cover = (await readFile(new URL('./public/cover.webp', import.meta.url))).toString('base64');
const svgHeaders = {
  'Content-Type': 'image/svg+xml; charset=utf-8',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; font-src data:; img-src data:; frame-ancestors 'none'",
};
const securityHeaders = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://avatars.githubusercontent.com; connect-src 'self' https://api.github.com; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
  ...(secure ? {'Strict-Transport-Security': 'max-age=31536000'} : {}),
};
const nonce = () => randomBytes(32).toString('hex');
const cookie = (key, value, age) => key + '=' + value + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + age
  + (secure ? '; Secure' : '');
function cleanup(map) {
  for (const [key, item] of map) if (item.expires < Date.now()) map.delete(key);
}

const assets = new Map([
  ['/beat.mp3', 'audio/mpeg'], ['/beat-seventies.mp3', 'audio/mpeg'], ['/beat-cassette.mp3', 'audio/mpeg'], ['/beat-zine.mp3', 'audio/mpeg'], ['/cover.webp', 'image/webp'], ['/og.png', 'image/png'], ['/sample.json', 'application/json'], ['/app.js', 'text/javascript'], ['/bsides.js', 'text/javascript'], ['/profile-cards.js', 'text/javascript'], ['/pressings.js', 'text/javascript'], ['/words.js', 'text/javascript'], ['/github-recap.js', 'text/javascript'], ['/style.css', 'text/css'],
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


// Early in a year there is little to show, so cards default to the finished year until April.
function featuredYear() {
  return new Date().getUTCMonth() < 3 ? currentYear - 1 : currentYear;
}

// A short pending/cache entry keeps repeated image requests from spending duplicate search calls.
async function figuresFor(login, year) {
  const key = login.toLowerCase() + ':' + year;
  const now = Date.now();
  const cached = figureCache.get(key);
  if (!process.env.GITHUB_TOKEN) return null;
  if (cached && cached.expires > now) return cached.data;
  if (now - lookupWindow.start > 60000) lookupWindow = {start: now, used: 0};
  if (lookupWindow.used >= lookupsPerMinute) return cached?.data ?? null;
  lookupWindow.used++;
  cleanup(figureCache);
  if (figureCache.size >= maxFigures) figureCache.delete(figureCache.keys().next().value);
  const entry = {expires: now + 60000};
  entry.data = publicWidgetFigures(github, login, year, process.env.GITHUB_TOKEN).then(figures => {
    entry.expires = Date.now() + (figures ? 6 * 3600000 : 600000);
    return figures;
  });
  figureCache.set(key, entry);
  return entry.data;
}

async function buildMix(viewer, build) {
  if (activeMixes >= 6 || (viewer ? viewer.building : activePublic >= 3)) {
    throw Object.assign(new Error('A mix is already building or Pushprint is busy. Try again shortly.'), {status: 429});
  }
  activeMixes++;
  if (viewer) viewer.building = true;
  else activePublic++;
  try {
    return await build();
  } finally {
    activeMixes--;
    if (viewer) viewer.building = false;
    else activePublic--;
  }
}

function keepSummary(login, year, mix) {
  const key = login.toLowerCase() + ':' + year;
  if (!summaries.has(key) && summaries.size >= maxFigures) summaries.delete(summaries.keys().next().value);
  summaries.set(key, {expires: Date.now() + 6 * 3600000, summary: summarize(mix)});
}

// An old summary is served while a new one is built. A first request waits briefly, then says it is pressing.
async function cardSummary(login, year) {
  const key = login.toLowerCase() + ':' + year;
  const known = summaries.get(key);
  const token = process.env.GITHUB_TOKEN;
  if (known?.expires > Date.now()) return known;
  if (!token) return {summary: null};
  if (Date.now() - cardBuilds.start > 3600000) cardBuilds = {start: Date.now(), used: 0};
  if (cardBuilding || cardBuilds.used >= cardBuildsPerHour) return known || {summary: null, pressing: true};
  cardBuilding = true;
  cardBuilds.used++;
  const build = buildMix(undefined, () => recap(github, login, year, token, [], {deep: true, exposeProfileCounts: false}))
    .then(mix => {
      keepSummary(login, year, mix);
      return summaries.get(key);
    })
    .catch(error => {
      // Remember a failure for a while, so a missing account is not rebuilt on every view.
      const entry = {expires: Date.now() + 600000, summary: known?.summary ?? null};
      if (error.status !== 429) summaries.set(key, entry);
      return entry;
    })
    .finally(() => { cardBuilding = false; });
  if (known?.summary) return known;
  let timer;
  const slow = new Promise(resolve => { timer = setTimeout(resolve, cardWait, {summary: null, pressing: true}); });
  return Promise.race([build, slow]).finally(() => clearTimeout(timer));
}

// Revoking is best effort: the session is already gone if GitHub cannot be reached.
async function revoke(token) {
  try {
    await fetch('https://api.github.com/applications/' + oauthId + '/token', {
      method: 'DELETE', body: JSON.stringify({access_token: token}), redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: {Accept: 'application/vnd.github+json', 'User-Agent': 'Pushprint',
        Authorization: 'Basic ' + Buffer.from(oauthId + ':' + oauthSecret).toString('base64')},
    });
  } catch {}
}

async function handle(request, response) {
  for (const [name, value] of Object.entries(securityHeaders)) response.setHeader(name, value);
  let url;
  try {
    url = new URL(request.url, 'http://localhost');
  } catch {
    response.writeHead(400).end('Bad request');
    return;
  }
  const cookies = new Map((request.headers.cookie || '').split(/; */).map(value => value.split('=')));
  const sessionKey = cookies.get(sessionCookie);
  const session = sessions.get(sessionKey);
  const viewer = session?.expires > Date.now() ? session : null;
  const privateAvailable = !!viewer && viewer.githubApp && (openToAll || viewer.user.login.toLowerCase() === owner);
  if (url.pathname === '/healthz' && ['GET', 'HEAD'].includes(request.method)) {
    response.writeHead(200, {'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store'}).end('ok\n');
    return;
  }
  if (url.pathname === '/api/session') {
    response.setHeader('Cache-Control', 'no-store');
    response.writeHead(200, {'Content-Type': 'application/json'}).end(JSON.stringify({
      configured: oauthReady, open: openToAll, installUrl, privateAvailable: !!privateAvailable, user: viewer?.user || null,
    }));
    return;
  }
  if (url.pathname === '/auth/login' && oauthReady) {
    cleanup(states);
    if (states.size >= maxPending) states.delete(states.keys().next().value);
    const state = nonce();
    const verifier = nonce();
    const requested = url.searchParams.get('returnTo')?.match(/^\/recap\/([a-z\d-]+)\?year=(\d{4})$/i);
    const year = Number(requested?.[2]);
    const returnTo = requested && usernamePattern.test(requested[1]) && year >= 2008 && year <= currentYear
      ? '/recap/' + requested[1] + '?year=' + year
      : '/?connected=1';
    states.set(state, {verifier, returnTo, expires: Date.now() + 600000});
    const params = new URLSearchParams({
      client_id: oauthId, state,
      code_challenge: createHash('sha256').update(verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    if (!appId) params.set('scope', 'read:user');
    if (callback) params.set('redirect_uri', callback);
    response.setHeader('Cache-Control', 'no-store');
    response.writeHead(302, {Location: 'https://github.com/login/oauth/authorize?' + params, 'Set-Cookie': cookie(stateCookie, state, 600)}).end();
    return;
  }
  if (url.pathname === '/auth/callback' && oauthReady) {
    response.setHeader('Cache-Control', 'no-store');
    const state = url.searchParams.get('state');
    const code = url.searchParams.get('code');
    const pending = states.get(state);
    try {
      if (!code || !pending || pending.expires < Date.now() || state !== cookies.get(stateCookie)) throw new Error('Invalid OAuth callback');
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
      // An owner-only App keeps nothing for anyone else.
      if (appId && !openToAll && user.login.toLowerCase() !== owner) {
        await revoke(token);
        response.writeHead(302, {Location: '/?connection=owner-only', 'Set-Cookie': cookie(stateCookie, '', 0)}).end();
        return;
      }
      cleanup(sessions);
      sessions.delete(sessionKey);
      if (sessions.size >= maxSessions) sessions.delete(sessions.keys().next().value);
      const key = nonce();
      const maxAge = Number.isFinite(expiresIn) && expiresIn > 0 ? Math.min(expiresIn, sessionMaxAge) : sessionMaxAge;
      sessions.set(key, {user: {login: user.login}, token, githubApp: !!appId, expires: Date.now() + maxAge * 1000});
      response.writeHead(302, {Location: pending.returnTo, 'Set-Cookie': [cookie(sessionCookie, key, maxAge), cookie(stateCookie, '', 0)]}).end();
    } catch {
      response.writeHead(302, {Location: '/?connection=failed', 'Set-Cookie': cookie(stateCookie, '', 0)}).end();
    }
    return;
  }
  if (url.pathname === '/auth/logout' && request.method === 'POST') {
    response.setHeader('Cache-Control', 'no-store');
    if (request.headers.origin && (callbackUrl ? request.headers.origin !== callbackUrl.origin
      : request.headers['sec-fetch-site'] !== 'same-origin')) {
      response.writeHead(403).end();
      return;
    }
    sessions.delete(sessionKey);
    if (session) await revoke(session.token);
    response.writeHead(204, {'Set-Cookie': cookie(sessionCookie, '', 0)}).end();
    return;
  }
  // A full public mix: GitHub's totals plus direct repo history, which is not capped like search.
  // Signed in, it uses the visitor's own token and quota, cached per session. Otherwise it uses the
  // server's public-only token, cached and shared for six hours, with new builds capped. When it
  // cannot build, it answers {fallback: true} and the browser does the search-only pass itself.
  if (url.pathname === '/api/mix') {
    if (request.method !== 'GET') {
      response.writeHead(405, {Allow: 'GET'}).end();
      return;
    }
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    const fallback = message => response.writeHead(503).end(JSON.stringify({fallback: true, error: message}));
    const username = url.searchParams.get('username') || '';
    const year = Number(url.searchParams.get('year'));
    if (!usernamePattern.test(username) || !Number.isInteger(year) || year < 2008 || year > currentYear) {
      response.writeHead(400).end(JSON.stringify({error: 'Enter a valid GitHub username and year.'}));
      return;
    }
    const token = viewer ? viewer.token : process.env.GITHUB_TOKEN;
    if (!token) {
      fallback('Full mixes need a server token.');
      return;
    }
    try {
      const sources = parseSources((url.searchParams.get('sources') || '').slice(0, 1900));
      const key = JSON.stringify([viewer ? sessionKey : 'public', username.toLowerCase(), year, sources]);
      cleanup(mixCache);
      let entry = mixCache.get(key);
      if (!entry) {
        if (!viewer) {
          if (Date.now() - publicBuilds.start > 3600000) publicBuilds = {start: Date.now(), used: 0};
          if (publicBuilds.used >= publicBuildsPerHour) {
            fallback('Pushprint is busy. Showing a quick search instead.');
            return;
          }
        }
        if (mixCache.size >= maxMixes) mixCache.delete(mixCache.keys().next().value);
        const data = buildMix(viewer, async () => {
          if (!viewer) publicBuilds.used++;
          const mix = await recap(github, username, year, token, sources, {
            deep: true, exposeProfileCounts: !!viewer,
            publicPullsFallback: viewer && process.env.GITHUB_TOKEN && viewer.token !== process.env.GITHUB_TOKEN
              ? path => github(path) : undefined,
          });
          // A plain public mix is what the card shows, so the two agree. Visitors' own tokens never feed cards.
          if (!viewer && !sources.length) keepSummary(username, year, mix);
          return mix;
        });
        entry = {expires: Date.now() + (viewer ? 600000 : 6 * 3600000), data};
        mixCache.set(key, entry);
        data.catch(() => { if (mixCache.get(key) === entry) mixCache.delete(key); });
      }
      response.end(JSON.stringify(await entry.data));
    } catch (error) {
      if (!viewer && [403, 429].includes(error.status)) {
        fallback('GitHub is limiting Pushprint. Showing a quick search instead.');
        return;
      }
      response.writeHead(error.status || 502).end(JSON.stringify({error: error.status ? error.message : 'GitHub could not load this mix. Try again shortly.'}));
    }
    return;
  }
  if (url.pathname === '/api/private') {
    response.setHeader('Content-Type', 'application/json; charset=utf-8');
    response.setHeader('Cache-Control', 'no-store');
    if (!privateAvailable) {
      response.writeHead(403).end(JSON.stringify({error: 'Sign in with an account that may play a private mix.'}));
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
      const result = await buildMix(viewer, async () => {
        const sources = await appPrivateSources(viewer.token);
        return request.method === 'GET' || !sources.length ? {count: sources.length}
          : recap(github, viewer.user.login, year, viewer.token, sources, {
            deep: true, publicPullsFallback: process.env.GITHUB_TOKEN && viewer.token !== process.env.GITHUB_TOKEN
              ? path => github(path) : undefined,
          });
      });
      if (sessions.get(sessionKey) !== viewer || viewer.expires <= Date.now()) {
        response.writeHead(401).end(JSON.stringify({error: 'Your GitHub connection has expired. Sign in again.'}));
        return;
      }
      response.end(JSON.stringify(result));
    } catch (error) {
      response.writeHead(error.status || 502).end(JSON.stringify({
        error: error.status ? error.message : 'GitHub could not load your private repositories.',
      }));
    }
    return;
  }
  const widget = url.pathname.match(/^\/(card|badge)\/([^/]+)\.svg$/);
  if (widget) {
    if (!['GET', 'HEAD'].includes(request.method)) {
      response.writeHead(405, {Allow: 'GET, HEAD'}).end();
      return;
    }
    const [, kind, login] = widget;
    const requested = Number(url.searchParams.get('year'));
    const year = Number.isInteger(requested) && requested >= 2008 && requested <= currentYear ? requested : featuredYear();
    if (!usernamePattern.test(login)) {
      response.writeHead(404).end('Not found');
      return;
    }
    let svg;
    let age;
    if (kind === 'card') {
      const {summary, pressing} = await cardSummary(login, year);
      svg = profileCard({login, year, summary, building: pressing}, {
        style: url.searchParams.get('style') || 'record',
        pressing: url.searchParams.get('pressing') || 'original',
        theme: url.searchParams.get('theme') === 'light' ? 'light' : 'dark', fonts, cover,
      });
      age = summary ? 3600 : pressing ? 60 : 300;
    } else {
      const figures = await figuresFor(login, year);
      svg = renderBadge({login, year, prs: figures?.prs});
      age = figures ? 3600 : 300;
    }
    response.writeHead(200, {...svgHeaders, 'Cache-Control': 'public, max-age=' + age}).end(svg);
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
      // Link previews for /recap/<login>. The login is checked against usernamePattern, so it needs no escaping.
      const login = url.pathname.match(/^\/recap\/([^/]+)\/?$/)?.[1];
      const named = login && usernamePattern.test(login) ? login : null;
      const origin = secure ? callbackUrl.origin : '';
      const tags = origin ? '<meta property="og:image" content="' + origin + '/og.png">'
        + '<meta property="og:url" content="' + origin + (named ? '/recap/' + named : '/') + '">' : '';
      let html = body.toString().replace('<head>', '<head><base href="/"><meta name="pushprint-mode" content="server">' + tags);
      if (named) {
        html = html.replace('<meta property="og:title" content="Pushprint — Your code. On record.">',
          '<meta property="og:title" content="@' + named + ' on record · Pushprint">')
          .replace('<meta property="og:description" content="A year of GitHub commits, pressed into a mixtape.">',
            '<meta property="og:description" content="Play @' + named + '’s year of GitHub commits as a mixtape.">');
      }
      body = html;
    }
    // Revalidate every load, so a phone does not keep running last release's script.
    response.writeHead(200, {'Content-Type': type + (/^(audio|font|image)\//.test(type) ? '' : '; charset=utf-8'), 'Cache-Control': 'no-cache'}).end(body);
  } catch {
    response.writeHead(500).end('Could not load app');
  }
}

createServer((request, response) => {
  handle(request, response).catch(() => {
    if (!response.headersSent) response.writeHead(500);
    response.end();
  });
}).listen(process.env.PORT || 3000, host);
