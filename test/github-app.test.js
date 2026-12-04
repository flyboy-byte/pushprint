import { spawn } from 'node:child_process';
import { once } from 'node:events';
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
  const owner = 'Bearer ghu_owner';
  const privateRepo = {full_name:'flyboy-byte/hidden-project', private:true, default_branch:'main', pushed_at:'2026-11-01T00:00:00Z'};
  if (url.pathname === '/user') return Response.json({login: token === owner ? 'flyboy-byte' : 'guest'});
  if (url.pathname === '/user/installations' && token === owner) return Response.json({
    total_count:2, installations:[{id:1, permissions:{contents:'read'}}, {id:2, permissions:{}}],
  });
  if (url.pathname === '/user/installations/1/repositories' && token === owner) return Response.json({
    total_count: 2, repositories: [privateRepo, {full_name:'flyboy-byte/public-project',private:false}],
  });
  if (url.pathname === '/user/installations/2/repositories') throw new Error('Unprivileged installation queried');
  if (url.pathname === '/users/flyboy-byte') return Response.json({login:'flyboy-byte', name:'Logan'});
  if (url.pathname === '/users/flyboy-byte/repos') return Response.json([]);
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

test('GitHub App OAuth verifies PKCE and limits private recaps to the authorized owner', async t => {
  const port = 31917;
  const base = 'http://localhost:' + port;
  const mock = 'data:text/javascript;base64,' + Buffer.from(mockedGitHub).toString('base64');
  const server = spawn(process.execPath, ['--import', mock, 'server.js'], {
    env: {
      ...process.env, PORT: String(port), PUSHPRINT_OWNER: 'flyboy-byte',
      GITHUB_APP_CLIENT_ID: 'app-id', GITHUB_APP_CLIENT_SECRET: 'app-secret',
      GITHUB_REDIRECT_URI: base + '/auth/callback',
    },
  });
  const exited = once(server, 'exit');
  t.after(async () => { server.kill(); await exited; });
  let ready;
  for (let attempt = 0; attempt < 25; attempt++) {
    try { ready = await fetch(base + '/api/session'); break; }
    catch { await setTimeout(40); }
  }
  assert.equal(ready?.status, 200);
  const request = (path, options = {}) => fetch(base + path, {redirect: 'manual', ...options});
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
  const guest = await signIn('guest');
  assert.equal((await request('/api/private', {headers: guest.headers})).status, 403);

  const owner = await signIn('owner', true);
  assert.deepEqual(await request('/api/session', owner).then(json), {
    configured: true, privateAvailable: true, user: {login: 'flyboy-byte'},
  });
  assert.deepEqual(await request('/api/private', owner).then(json), {count:1});
  const crossOrigin = await request('/api/private?year=2026', {
    method: 'POST', headers: {...owner.headers, Origin: 'https://example.com'},
  });
  assert.equal(crossOrigin.status, 403);
  const privateResponse = await request('/api/private?year=2026&username=guest', {method:'POST', headers:owner.headers});
  assert.equal(privateResponse.headers.get('cache-control'), 'no-store');
  const mix = await privateResponse.json();
  assert.equal(mix.username, 'flyboy-byte');
  assert.equal(mix.commits, 1);
  const commit = mix.tracks[3].projects[0].commits[0];
  assert.equal(commit.title, 'Private commit');

  const publicResponse = await request('/api/recap?username=flyboy-byte&year=2026&sources=flyboy-byte%2Fhidden-project', owner);
  assert.equal((await publicResponse.json()).commits, 0);
  await request('/auth/logout', {method:'POST', headers:owner.headers});
  assert.equal((await request('/api/private', owner)).status, 403);
});
