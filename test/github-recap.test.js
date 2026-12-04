import test from 'node:test';
import assert from 'node:assert/strict';
import {contributions, parseSources, publicPullRequestCount, recap} from '../public/github-recap.js';

const repository = {full_name: 'owner/project', private: false, fork: false, default_branch: 'main', language: 'Rust'};
const row = (sha, date = '2026-01-01T23:30:00-08:00') => ({
  sha, repository, commit: {author: {date}, message: sha},
});

test('direct branch history fills search gaps without double-counting commits or reading private repos', async () => {
  const requests = [];
  const api = async (path, token) => {
    assert.equal(token, 'test-token');
    requests.push(path);
    if (path === '/users/alex') return {login: 'alex'};
    if (path.startsWith('/search/commits?')) return {total_count: 1, items: [row('shared')]};
    if (path.startsWith('/search/issues?')) return {total_count: 0};
    if (path.startsWith('/users/alex/repos?')) return [];
    if (path === '/repos/owner/project') return repository;
    if (path === '/repos/owner/private') return {private: true};
    if (path.startsWith('/repos/owner/project/commits?')) {
      const url = new URL(path, 'https://api.github.com');
      assert.equal(url.searchParams.get('sha'), 'feature/nested');
      assert.equal(url.searchParams.get('author'), 'alex');
      return [row('shared'), row('branch-only'), row('older', '2025-12-30T22:00:00Z')];
    }
    return {stats: {total: 10}};
  };
  const sources = parseSources('owner/project@feature/nested\nowner/private');
  const result = await recap(api, 'alex', 2026, 'test-token', sources);
  assert.equal(result.commits, 2);
  assert.equal(result.added, 1);
  assert.equal(result.scannedMatches, 1);
  assert.deepEqual(result.days, {'2026-01-01': 2});
  assert.deepEqual(result.languages, {Rust: 1});
  assert.deepEqual(result.sources.map(source => [source.state, source.commitCount]), [['complete', 2], ['unavailable', 0]]);
  assert.equal(requests.some(path => path.startsWith('/repos/owner/private/commits')), false);
});

test('a direct scan can still build a recap when the search quota runs out', async () => {
  const api = async path => {
    if (path === '/users/alex') return {login: 'alex'};
    if (path.startsWith('/search/commits?')) throw Object.assign(new Error('Limited'), {status: 403});
    if (path.startsWith('/search/issues?')) return {total_count: 0};
    if (path.startsWith('/users/alex/repos?')) return [];
    if (path === '/repos/owner/project') return repository;
    if (path.startsWith('/repos/owner/project/commits?')) return [row('branch-only')];
    return {};
  };
  const result = await recap(api, 'alex', 2026, undefined, parseSources('owner/project'));
  assert.equal(result.commits, 1);
  assert.equal(result.searchUnavailable, true);
  assert.equal(result.limited, true);
});

test('repository inputs deduplicate and reject paths outside GitHub repos', () => {
  assert.deepEqual(parseSources('Owner/project@main, owner/project@main'), [{name: 'owner/project', ref: 'main'}]);
  assert.throws(() => parseSources('https://github.com/owner/project'), /owner\/repo/);
  assert.throws(() => parseSources('owner/..'), /owner\/repo/);
  assert.throws(() => parseSources(Array.from({length: 7}, (_, i) => 'owner/repo' + i).join(',')), /six/);
});

test('private history requires an explicit private source and rejects a public source for the same repo', async () => {
  const repo = {...repository, private: true};
  let historyCalls = 0;
  const api = async path => {
    if (path === '/users/alex') return {login: 'alex'};
    if (path.startsWith('/search/commits?')) return {total_count: 2, items: [
      {...row('indexed-private'), repository: {...repo, full_name: 'owner/other-private'}},
      {...row('indexed-internal'), repository: {...repository, visibility: 'internal'}},
    ]};
    if (path.startsWith('/search/issues?')) return {total_count: 0};
    if (path.startsWith('/users/alex/repos?')) return [];
    if (path === '/repos/owner/project') return repo;
    if (path.startsWith('/repos/owner/project/commits?')) {
      historyCalls++;
      return [row('authorized-private-commit')];
    }
    return {};
  };
  const publicResult = await recap(api, 'alex', 2026, 'test-token', parseSources('owner/project'));
  assert.equal(publicResult.commits, 0);
  assert.equal(historyCalls, 0);
  const privateResult = await recap(api, 'alex', 2026, 'test-token', [{name: 'owner/project', private: true}]);
  assert.equal(privateResult.commits, 1);
  assert.equal(privateResult.scannedMatches, 0);
  assert.equal(historyCalls, 1);
});

test('profile figures need a token, drop private repo names, and fail soft', async () => {
  assert.equal(await contributions(async () => assert.fail('no request without a token'), 'alex', 2026), null);
  assert.equal(await contributions(async () => { throw new Error('down'); }, 'alex', 2026, 'token'), null);
  const entry = (name, visibility, totalCount) => ({repository: {nameWithOwner: name, visibility}, contributions: {totalCount}});
  const api = async (path, token, init) => {
    assert.equal(path, '/graphql');
    assert.equal(init.method, 'POST');
    return {data: {user: {contributionsCollection: {
      totalCommitContributions: 5, totalPullRequestContributions: 1, totalPullRequestReviewContributions: 2,
      totalIssueContributions: 0, restrictedContributionsCount: 3,
      contributionCalendar: {totalContributions: 9, weeks: [{contributionDays: [
        {date: '2025-12-31', contributionCount: 4}, {date: '2026-01-01', contributionCount: 9}, {date: '2026-01-02', contributionCount: 0},
      ]}]},
      commitContributionsByRepository: [entry('alex/secret', 'PRIVATE', 9), entry('alex/staff', 'INTERNAL', 4), entry('alex/open', 'PUBLIC', 5)],
    }}}};
  };
  const result = await contributions(api, 'alex', 2026, 'token');
  assert.deepEqual(result.days, {'2026-01-01': 9});
  assert.deepEqual(result.repositories, [{name: 'alex/open', count: 5}]);
  assert.equal(result.reviews, 2);
});

test('repos GitHub counts higher than search returned are read directly', async () => {
  const api = async path => {
    if (path === '/users/alex') return {login: 'alex'};
    if (path.startsWith('/search/commits?')) return {total_count: 1, items: [row('shared')]};
    if (path.startsWith('/search/issues?')) return {total_count: 0};
    if (path.startsWith('/users/alex/repos?')) return [];
    if (path === '/graphql') return {data: {user: {contributionsCollection: {
      contributionCalendar: {totalContributions: 2, weeks: []},
      commitContributionsByRepository: [{repository: {nameWithOwner: 'owner/project', visibility: 'PUBLIC'}, contributions: {totalCount: 2}}],
    }}}};
    if (path === '/repos/owner/project') return repository;
    if (path.startsWith('/repos/owner/project/commits?')) return [row('shared'), row('unindexed')];
    return {stats: {total: 10}};
  };
  const result = await recap(api, 'alex', 2026, 'token');
  assert.equal(result.commits, 2);
  assert.equal(result.added, 1);
});

test('partial public PR counts can fall back and a confirmed zero skips retry', async () => {
  let attempts = 0;
  const fallback = async path => {
    attempts++;
    const query = new URL(path, 'https://api.github.com').searchParams.get('q');
    assert.equal(query, 'author:alex is:public is:pr created:2026-01-01..2026-12-31');
    return {total_count: 459};
  };
  assert.equal(await publicPullRequestCount(async () => ({total_count: 1, incomplete_results: true}),
    'alex', 2026, 'test-token', {publicPullsFallback: fallback}), 459);
  assert.equal(await publicPullRequestCount(async () => ({total_count: 0}),
    'alex', 2026, 'test-token', {publicPullsFallback: fallback}), 0);
  assert.equal(attempts, 1);
  assert.equal(await publicPullRequestCount(async () => { throw new Error('limited'); }, 'alex', 2026), null);
});
