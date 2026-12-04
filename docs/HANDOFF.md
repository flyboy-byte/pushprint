# Pushprint handoff

## Current state

Last deployment verified: 2026-12-03 (2026-12-04 UTC), backend v1.0.1 at `e4e3783`.

- Repository and production branch are [flyboy-byte/pushprint on `main`](https://github.com/flyboy-byte/pushprint). The [hosted recap](https://pushprint.flyboybyte.com/recap/flyboy-byte) runs on Node. The [static Pages edition](https://flyboy-byte.github.io/pushprint/) is deployed through GitHub Actions. A [sample mix](https://flyboy-byte.github.io/pushprint/?user=sample&demo=1) works without GitHub access.
- The public site supports username and year lookup, direct public repo and branch scans, a searchable quarterly tracklist, a top-project spotlight, optional original audio, and shareable covers and tracklists. Its [README badge](https://flyboy-byte.github.io/pushprint/badge.svg) is a public entry into the owner's mix.
- The Pages token connection is deployed. It accepts a fine-grained token for the current tab. Anyone can play a private mix from repos their own token can read.
- The Node GitHub App flow is implemented and tested with mocked GitHub responses. There is no verified production OAuth callback deployment or real account test. The Pages build can link to a configured Node origin when there is one. See [Account connection and private mixes](../README.md#account-connection-and-private-mixes).

## Recap fixes awaiting deployment

- The signed-in viewer's own public cover offers a private mix for the selected year. The Node callback preserves a validated public recap path and year. Private data stays in the active mix and public exports return when switching back.
- The phone player keeps its progress bar and playback controls in place while longer tracks scroll inside it.
- Recap covers and profile cards use the same public PR search. A failed or incomplete authenticated lookup can retry with the Node server's configured token or with an anonymous request on Pages. The commit coverage note distinguishes unique SHAs from GitHub profile contributions and reports incomplete repo scans. The remaining signed-in contribution gap from the December screenshots needs a check with the live account before it can be attributed.

## Built 2026-12-03

Public recaps can run in the browser in both modes. Node also offers a server-built public mix when GitHub credentials and request limits permit it. Server hardening, profile figures and gap scans, profile card, link preview, story export, native share, year-over-year line and default year. See [the scope](SCOPE.md) for what is left.

## Address

Decided by the owner 2026-12-03 (supersedes a same-day plan to move the subdomain to Pages, which was cancelled before DNS changed): `pushprint.flyboybyte.com` runs the Node server on the owner's VPS, with GitHub sign-in open to anyone (`PUSHPRINT_PRIVATE=anyone`) and per-user `/card/<login>.svg` and `/badge/<login>.svg`, as ArtCraft Contributors does. `flyboy-byte.github.io/pushprint` stays as the fork-friendly static build with token connection, and has no custom domain. A push to `main` updates Pages only; the server is redeployed separately (server details live outside this repository).

## Counting (2026-12-03)

Signed in on the server, `/api/mix` builds the mix with the visitor's own token: GitHub's contribution count, then every public repo GitHub counts read directly (up to 100 repos, 5,000 commits each). Measured: flyboy-byte 2026 listed 2,553 of 2,714 GitHub-counted commits in 18 s, up from 618 anonymously. Visitors who are not signed in get the same full build from the server's public-only `GITHUB_TOKEN`, shared and cached for six hours, at most 40 new builds an hour and 3 at once; without the token or over the cap they get the search-only pass in the browser. Measured without signing in: flyboy-byte 2,554 of 2,715 (16 s); sindresorhus 4,113 of 5,210 (28 s; GitHub lists per-repo counts for 100 repos at most). Private mixes read the same public repos plus up to 50 private ones. The sample mix is a real snapshot in `public/sample.json` (torvalds 2026: 3,705 of 3,720), refreshed with `GITHUB_TOKEN=… npm run sample`.

## Product intent and references

Pushprint tells a developer's year through the repos and commits behind it. The player moves from **Cover** to **Peak Volume**, **Tracklist**, **Deep Cuts**, and **Liner Notes**. The visual direction is a music recap with original vinyl artwork, short slides, and an optional beat. Private mixes are open to everyone through their own token (owner's decision, 2026-12-03). Public username lookup and fork setup stay simple.

Use adjacent projects as research:

| Reference | Idea carried into Pushprint |
| --- | --- |
| [CommitRecap](https://pub.towardsai.net/i-built-commitrecap-so-your-github-year-reads-like-a-story-not-a-spreadsheet-72ffba1a8b04) | A visual sequence with a shareable ending. |
| [GitHub Wrapped](https://github.com/deepdotspace/githubwrapped) | A standout project that people can recognize in their year. |
| [Commit Story](https://github.com/sabahattink/commit-story) | Repository-level navigation and dated history. |
| [codewrapped](https://github.com/ArkaKhorchidian/codewrapped) | Local Git history shows where a public GitHub index has blind spots. Pushprint keeps its current data sources inside GitHub. |
| [ArtCraft Contributors](https://github.com/Silvertree2010/artcraft-contributors) | Separate a public README badge from a signed-in dashboard. ArtCraft uses a Node OAuth callback. Pushprint uses a GitHub App for selected-repo access in Node mode. |

The owner clarified that these are references for improvements to Pushprint. Keep its own identity and the agreed mobile behavior. In particular, **What you shipped** opens with every quarter and repo collapsed.

## How the pieces fit

| File | Responsibility |
| --- | --- |
| [`public/index.html`](../public/index.html), [`public/style.css`](../public/style.css) | Page shell, connection dialogs, and responsive visuals. |
| [`public/app.js`](../public/app.js) | Five-track player, routing, coverage continuation, connection UI, public exports, and local liner notes. |
| [`public/github-recap.js`](../public/github-recap.js) | Shared GitHub query scheduling, direct scans, deduplication, and recap aggregation. |
| [`server.js`](../server.js) | Node static, sign-in and private routes, GitHub App authorization, and server-side owner checks. |
| [`scripts/build-pages.js`](../scripts/build-pages.js) and [Pages workflow](../.github/workflows/pages.yml) | Produce `dist/`, generate the public badge, and optionally configure a link from Pages to a hosted Node sign-in. |
| [`test/`](../test/) | Regression tests for coverage, repo access, and GitHub App OAuth with synthetic responses. |

### Public counts and coverage

- The discovery query searches public default-branch commits attributed to the selected GitHub user. Search results may lag, omit commits, hit GitHub's 1,000-result query cap, or be rate-limited. A recap is evidence for the data loaded, with coverage shown separately.
- The initial pass splits busy years into date windows and works across quarters. **Continue scan** on Pages reuses successful search pages held in memory, adds smaller windows when needed, and can wait for a short rate-limit reset. Stopping a scan keeps the already displayed recap. A clean reload starts a new lookup.
- **Search matches loaded** counts distinct repository-and-SHA pairs. **Commits found** counts unique SHAs after merging source scans. The same commit can appear in multiple repos, especially in copies or forks. Repository rows and quarterly counts use the chosen attribution for each SHA.
- **Include specific repos or branches** directly scans up to six public sources using `owner/repo` or `owner/repo@branch`. This reaches refs outside default-branch search and reports partial or unavailable sources. Review coverage before treating a low number as absence of activity.
- PR totals count authored public PRs opened that year. Language counts use available primary-language metadata for contributing repos. Commit size is a sample of up to eight commits. These measures answer different questions from total GitHub contributions.

### Connection modes and privacy

**Pages-only.** The browser calls the GitHub API directly. A fine-grained token stays in tab memory and clears on reload or disconnect. Any connected account can mix up to 50 recently pushed private repos accessible to the selected token. The app does not add that data to the public URL, exports, or local notes.

**Node with a GitHub App.** `/auth/login` creates a short-lived state and PKCE verifier. The callback checks state, then submits the code and PKCE verifier to GitHub from the server and verifies the returned identity. The browser gets an opaque session cookie. Sessions are kept in process memory and expire within eight hours or when the server restarts. `/api/private` requires the configured owner and an App session. The server rechecks accessible installations and repos before scanning, and returns private responses with `Cache-Control: no-store`. The legacy OAuth App settings only sign a visitor in.

**Public widgets.** Node serves the multi-theme card and compact badge per account. Pages also generates static variants for the repository owner. Both render from public REST counts. The card shares the player’s cover art, and its commit-match count is distinct from the deduplicated mix total.

## What has been verified

- Local syntax checks, Node tests, and the Pages build pass. Mocked integration tests cover OAuth state, PKCE, session lifetime and access checks, and the public/private separation.
- Browser checks exercised phone-sized playback, closed-by-default quarters and repos, repository filtering, public exports, token lifetime, and owner/guest isolation with synthetic data.
- A simulated 3,200-match public lookup completed after a rate-limit retry without repeating the already fetched annual page. Production GitHub indexing and quotas can still leave real lookups incomplete.
- GitHub Pages served the updated player and public badge. See the [player deployment](https://github.com/flyboy-byte/pushprint/actions/runs/47247293821) and [badge deployment](https://github.com/flyboy-byte/pushprint/actions/runs/47243860611).

## Open work

- The [2026 recap discrepancy log](RECAP-DISCREPANCIES.md) records the signed-in mobile report and the separate public-card comparison.

1. Try a private mix with a real token, and have a second account try it.
2. Full-year commit data for visitors without a token.
3. Try the story export, share button and profile count lines in a real browser.

## Backend v1.0.3 (2026-12-04)

PRs 1 and 2 are merged. The repo selection link stays once private repos are available. Signed-out full mixes say they used direct reads. Installed from the release archive at `/opt/pushprint-server-v1.0.3`, with `/opt/pushprint` linked to it; v1.0.1 and v1.0.2 stay for rollback. A real-account sign-in and private mix are still unverified.

## Backend v1.0.0

The [deployment guide](DEPLOY.md) covers the tagged Node archive, checksum, TLS proxy, health check, and rollback. See the [security review](SECURITY-AUDIT.md) for release fixes and host-side verification still open. The owner manages the VPS deployment separately from GitHub Pages.

The public **Liner Notes** track can copy a year-pinned `<picture>` block for the selected user's profile README. Hosted instances point at their own card routes; Pages can use a configured Node origin or the official hosted card service. Private and sample mixes do not generate a profile embed.

## Backend v1.0.1 deployment (2026-12-03)

Installed the published v1.0.1 archive after verifying its SHA-256 checksum and running syntax checks, all 17 tests, and the Pages build under Node 24.15.0 on the VPS. `/opt/pushprint` now links to `/opt/pushprint-server-v1.0.1`; the previous installation is preserved at `/opt/pushprint-backup-pre-v1.0.1`. The existing systemd unit and external credentials remain in place. To roll back, replace the symlink with that backup directory and restart `pushprint.service`.

Verified HTTPS health (`/healthz`), sample routes and data, themed card and badge responses, and signed-out private access rejection with `Cache-Control: no-store`. Hosted and Pages `app.js` hashes match the release. The Pages deployment and backend publication workflows succeeded for `e4e3783`. The proxy disables callback access logs and applies rate limits to auth and API routes. Browser automation was unavailable, so interactive playback, README copying, and real-account OAuth/private flows remain unverified in this deployment pass.
