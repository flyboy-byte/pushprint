import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { connect } from 'node:net';
import test from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout } from 'node:timers/promises';

const mockedGitHub = `
import { createHash } from 'node:crypto';
globalThis.fetch = async (input, options) => {
  const url = new URL(input);
  if (url.hostname === 'github.com' && url.pathname === '/login/oauth/access_token') {
    const params = options.body;
    if (params.get('client_secret') !== 'app-secret' || !params.get('code_verifier')) throw new Error('Incomplete token exchange');
    const [label, challenge] = params.get('code').split('.');
    const computed = createHash('sha256').update(params.get('code_verifier')).digest('base64url');
    if (computed !== challenge) throw new Error('Invalid PKCE verifier');
    return Response.json({access_token: 'ghu_' + label, expires_in: 3600});
  }
  const token = options.headers.Authorization;
  if (url.pathname.startsWith('/applications/')) return new Response(null, {status:204});
  if (url.pathname === '/graphql') {
    const {variables} = JSON.parse(options.body);
    if (!['alex', 'flyboy-byte'].includes(variables.login.toLowerCase())) return Response.json({data: {user: null}});
    const year = variables.from.slice(0, 4);
    return Response.json({data: {user: {contributionsCollection: {
      totalCommitContributions: 5, totalPullRequestContributions: 0, totalPullRequestReviewContributions: 0,
      totalIssueContributions: 0, restrictedContributionsCount: 0,
      contributionCalendar: {totalContributions: 42, weeks: [{contributionDays: [{date: year + '-03-02', contributionCount: 4}]}]},
      commitContributionsByRepository: [
        {repository: {nameWithOwner: 'alex/secret-plans', visibility: 'PRIVATE'}, contributions: {totalCount: 9}},
        {repository: {nameWithOwner: 'alex/<tool>', visibility: 'PUBLIC'}, contributions: {totalCount: 4}},
      ],
    }}}});
  }
  const owner = 'Bearer ghu_owner';
  const privateRepo = {full_name:'flyboy-byte/hidden-project', private:true, default_branch:'main', pushed_at:'2026-11-01T00:00:00Z'};
  if (url.pathname === '/user') return Response.json({login: token === owner ? 'flyboy-byte' : 'guest'});
  if (url.pathname === '/user/installations' && token === owner) {
    await new Promise(resolve => setTimeout(resolve, 30));
    return Response.json({total_count:2, installations:[{id:1, permissions:{contents:'read'}}, {id:2, permissions:{}}]});
  }
  if (url.pathname === '/user/installations/1/repositories' && token === owner) return Response.json({
    total_count: 2, repositories: [privateRepo, {full_name:'flyboy-byte/public-project',private:false}],
  });
  if (url.pathname === '/user/installations/2/repositories') throw new Error('Unprivileged installation queried');
  if (url.pathname === '/users/flyboy-byte') return Response.json({login:'flyboy-byte', name:'Logan'});
  if (url.pathname === '/users/flyboy-byte/repos') return Response.json([]);
  if (url.pathname.startsWith('/search/')) {
    const query = url.searchParams.get('q') || '';
    if (url.pathname === '/search/issues' && query.includes('author:flyboy-byte')) {
      if (token === owner) return new Response(null, {status:403});
      if (token === 'Bearer server-token' && query.includes(' is:public is:pr ')) return Response.json({total_count:459});
    }
    if (query.includes('author:alex')) {
      if (!query.includes(' is:public ')) throw new Error('Widget must use public search');
      return Response.json({total_count: url.pathname === '/search/commits' ? 96 : 7});
    }
    if (query.includes('author:nobody')) return new Response(null, {status:422});
  }
  if (url.pathname.startsWith('/search/')) return Response.json({total_count:0, items:[]});
  if (url.pathname === '/repos/flyboy-byte/hidden-project' && token === owner) return Response.json(privateRepo);
  if (url.pathname === '/repos/flyboy-byte/hidden-project/commits' && token === owner) return Response.json([{
    sha: 'private-hash',
    commit: {author: {date: '2026-11-08T10:30:00Z'}, message: 'Private commit'},
  }]);
  if (url.pathname === '/repos/flyboy-byte/hidden-project/commits/private-hash') return Response.json({});
  return new Response(null, {status:404});
};
`;

async function start(t, port, env = {}) {
  const base = 'http://localhost:' + port;
  const mock = 'data:text/javascript;base64,' + Buffer.from(mockedGitHub).toString('base64');
  const server = spawn(process.execPath, ['--import', mock, 'server.js'], {
    env: {
      ...process.env, PORT: String(port), PUSHPRINT_OWNER: 'flyboy-byte',
      GITHUB_APP_CLIENT_ID: 'app-id', GITHUB_APP_CLIENT_SECRET: 'app-secret',
      GITHUB_REDIRECT_URI: base + '/auth/callback', ...env,
    },
  });
  const exited = once(server, 'exit');
  t.after(async () => { server.kill(); await exited; });
  let ready;
  for (let attempt = 0; attempt < 100; attempt++) {
    try { ready = await fetch(base + '/api/session'); break; }
    catch { await setTimeout(40); }
  }
  assert.equal(ready?.status, 200);
  return (path, options = {}) => fetch(base + path, {redirect: 'manual', ...options});
}

async function attempt(request, code, returnTo) {
  const query = returnTo ? '?' + new URLSearchParams({returnTo}) : '';
  const login = await request('/auth/login' + query);
  const state = new URL(login.headers.get('location')).searchParams;
  return request('/auth/callback?' + new URLSearchParams({state: state.get('state'), code: code + '.' + state.get('code_challenge')}),
    {headers: {Cookie: login.headers.get('set-cookie').split(';')[0]}});
}

test('sign-in returns to the requested public year and rejects outside destinations', async t => {
  const request = await start(t, 31925);
  const recap = '/recap/flyboy-byte?year=2025';
  assert.equal((await attempt(request, 'owner', recap)).headers.get('location'), recap);
  for (const invalid of ['//example.com/recap/flyboy-byte?year=2025',
    'https://example.com/recap/flyboy-byte?year=2025', recap + '&private=1', '/recap/flyboy-byte?year=9999']) {
    assert.equal((await attempt(request, 'owner', invalid)).headers.get('location'), '/?connected=1');
  }
});

test('a malformed request target does not stop the server', async t => {
  await start(t, 31918);
  const socket = connect(31918, 'localhost');
  await once(socket, 'connect');
  socket.end('GET // HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n');
  let reply = '';
  for await (const chunk of socket) reply += chunk;
  assert.match(reply, /^HTTP\/1\.1 400/);
  assert.equal((await fetch('http://localhost:31918/api/session')).status, 200);
});

test('owner-only mode stores no session for other accounts', async t => {
  const request = await start(t, 31919);
  const response = await attempt(request, 'guest');
  assert.equal(response.headers.get('location'), '/?connection=owner-only');
  assert.equal(response.headers.getSetCookie().some(value => /^pushprint=/.test(value)), false);
});

test('open mode gives each account only its own session', async t => {
  const request = await start(t, 31920, {PUSHPRINT_PRIVATE: 'anyone'});
  const sign = async code => ({headers: {Cookie: (await attempt(request, code)).headers.getSetCookie()[0].split(';')[0]}});
  const owner = await sign('owner');
  const guest = await sign('guest');
  const session = options => request('/api/session', options).then(response => response.json());
  assert.equal((await session(guest)).user.login, 'guest');
  assert.equal((await session(owner)).user.login, 'flyboy-byte');
  // The mock rejects installation lookups for any token but the owner's.
  const denied = await request('/api/private', guest);
  assert.notEqual(denied.status, 200);
  assert.doesNotMatch(await denied.text(), /hidden-project/);
});

test('GitHub App OAuth verifies PKCE and limits private recaps to the authorized owner', async t => {
  const request = await start(t, 31917);
  const json = response => response.json();
  async function signIn(code, inspectBadState = false) {
    const login = await request('/auth/login');
    assert.equal(login.status, 302);
    const {searchParams} = new URL(login.headers.get('location'));
    assert.equal(searchParams.get('client_id'), 'app-id');
    assert.equal(searchParams.get('code_challenge_method'), 'S256');
    assert.equal(searchParams.has('scope'), false);
    const stateCookie = login.headers.get('set-cookie').split(';')[0];
    if (inspectBadState) {
      const rejected = await request('/auth/callback?state=wrong&code=' + code, {headers: {Cookie: stateCookie}});
      assert.equal(rejected.headers.get('location'), '/?connection=failed');
    }
    const challenge = searchParams.get('code_challenge');
    const callback = '/auth/callback?' + new URLSearchParams({state: searchParams.get('state'), code: code + '.' + challenge});
    const signedIn = await request(callback, {headers: {Cookie: stateCookie}});
    assert.equal(signedIn.headers.get('location'), '/?connected=1');
    const cookie = signedIn.headers.getSetCookie()[0];
    assert.match(cookie, /HttpOnly; SameSite=Lax; Max-Age=3600/);
    assert.doesNotMatch(cookie, /ghu_/);
    const replay = await request(callback, {headers: {Cookie: stateCookie}});
    assert.equal(replay.headers.get('location'), '/?connection=failed');
    return {headers: {Cookie: cookie.split(';')[0]}};
  }

  assert.equal((await request('/api/private')).status, 403);
  const owner = await signIn('owner', true);
  assert.deepEqual(await request('/api/session', owner).then(json), {
    configured: true, open: false, installUrl: null, privateAvailable: true, user: {login: 'flyboy-byte'},
  });
  assert.deepEqual(await request('/api/private', owner).then(json), {count:1});
  const crossOrigin = await request('/api/private?year=2026', {
    method: 'POST', headers: {...owner.headers, Origin: 'https://example.com'},
  });
  assert.equal(crossOrigin.status, 403);
  const build = {method:'POST', headers:owner.headers};
  const responses = await Promise.all([
    request('/api/private?year=2026&username=guest', build),
    request('/api/private?year=2026', build),
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 429]);
  const privateResponse = responses.find(response => response.status === 200);
  assert.equal(privateResponse.headers.get('cache-control'), 'no-store');
  const mix = await privateResponse.json();
  assert.equal(mix.username, 'flyboy-byte');
  assert.equal(mix.commits, 1);
  const commit = mix.tracks[3].projects[0].commits[0];
  assert.equal(commit.title, 'Private commit');

  assert.equal((await request('/api/recap?username=flyboy-byte&year=2026', owner)).status, 404);
  assert.equal((await request('/auth/logout', {
    method:'POST', headers:{...owner.headers, Origin:'https://example.com'},
  })).status, 403);
  assert.equal((await request('/api/session', owner).then(json)).user.login, 'flyboy-byte');
  await request('/auth/logout', {method:'POST', headers:owner.headers});
  assert.equal((await request('/api/private', owner)).status, 403);
});

test('cards and badges work for any account and never show private repo names', async t => {
  const request = await start(t, 31921, {GITHUB_TOKEN: 'server-token'});
  const card = await request('/card/flyboy-byte.svg');
  assert.equal(card.status, 200);
  assert.match(card.headers.get('content-type'), /^image\/svg\+xml/);
  assert.match(card.headers.get('content-security-policy'), /default-src 'none'/);
  const svg = await card.text();
  assert.match(svg, /ACTIVE DAYS/);
  assert.match(svg, /data:image\/webp;base64,/);
  assert.doesNotMatch(svg, /secret-plans|hidden-project|CONTRIBUTIONS|>42</);
  assert.match(await request('/card/flyboy-byte.svg?theme=light').then(response => response.text()), /#f8f7f2/);
  for (const style of ['year', 'week', 'tracks', 'constructor']) {
    const styled = await request('/card/flyboy-byte.svg?style=' + style);
    assert.equal(styled.status, 200);
    assert.doesNotMatch(await styled.text(), /hidden-project|undefined|NaN/);
  }
  assert.match(await request('/badge/alex.svg').then(response => response.text()), /7 PUBLIC PRS/);
  assert.match(await request('/card/nobody.svg').then(response => response.text()), /PRESS PLAY TO EXPLORE/);
  assert.equal((await request('/card/not_a%20name.svg')).status, 404);
  const page = await request('/recap/alex').then(response => response.text());
  assert.match(page, /og:title" content="@alex on record/);
});

test('without a server token, cards fall back and cache briefly', async t => {
  const request = await start(t, 31922, {GITHUB_TOKEN: '', GITHUB_APP_SLUG: 'pushprint-test', PUSHPRINT_PRIVATE: 'anyone'});
  const card = await request('/card/alex.svg');
  assert.match(await card.text(), /PRESS PLAY TO EXPLORE/);
  assert.equal(card.headers.get('cache-control'), 'public, max-age=300');
  const session = await request('/api/session').then(response => response.json());
  assert.equal(session.installUrl, 'https://github.com/apps/pushprint-test/installations/new');
  assert.equal(session.open, true);
});

test('a full mix needs a session and uses the visitor\'s own token', async t => {
  const request = await start(t, 31923, {PUSHPRINT_PRIVATE: 'anyone'});
  const anonymous = await request('/api/mix?username=flyboy-byte&year=2026');
  assert.equal(anonymous.status, 503);
  assert.equal((await anonymous.json()).fallback, true);
  const owner = {headers: {Cookie: (await attempt(request, 'owner')).headers.getSetCookie()[0].split(';')[0]}};
  assert.equal((await request('/api/mix?username=not%20valid&year=2026', owner)).status, 400);
  const mix = await request('/api/mix?username=flyboy-byte&year=2026', owner);
  assert.equal(mix.status, 200);
  assert.equal(mix.headers.get('cache-control'), 'no-store');
  assert.equal((await mix.json()).username, 'flyboy-byte');
});

test('without signing in, a full mix uses the server token and is shared', async t => {
  const request = await start(t, 31924, {GITHUB_TOKEN: 'server-token'});
  const first = await request('/api/mix?username=flyboy-byte&year=2026');
  assert.equal(first.status, 200);
  const mix = await first.json();
  assert.equal(mix.username, 'flyboy-byte');
  assert.equal(mix.counted, null);
  assert.equal(mix.reviews, null);
  assert.equal((await request('/api/mix?username=flyboy-byte&year=2026')).status, 200);
});

test('a signed-in public mix can use server public PR counts when the user lookup fails', async t => {
  const request = await start(t, 31926, {GITHUB_TOKEN: 'server-token'});
  const login = await attempt(request, 'owner');
  const response = await request('/api/mix?username=flyboy-byte&year=2026', {
    headers: {Cookie: login.headers.getSetCookie()[0].split(';')[0]},
  });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).prs, 459);
});
