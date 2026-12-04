# Scope: profile widget, yearly check, share to friends

Status: 2026-12-03. The owner said to build it all out. Pushed and deployed to Pages and the subdomain the same day. Build progress is at the end.

## Intended use (from the owner)

A profile README widget, a once-a-year look, a share to friends. Low traffic. Custom subdomain on the owner's server. Make it great.

## Recommendation

Put the effort into the widget and the share. Neither needs strangers' tokens or, at first, a server.
Keep private mixes owner-only. Opening them to everyone means holding other people's tokens for a feature used about once a year.

## 1. The widget (biggest win, no server)

An animated SVG "record" built by the Pages workflow, replacing the small `badge.svg`:

- spinning vinyl, year and @login on the label
- twelve-month waveform with the peak month lit
- commits, active days, longest streak, top project
- light and dark variants through `<picture>` in the README

Constraints: an SVG shown as an image in a README runs no scripts and loads nothing external, so fonts are embedded as data URIs; use CSS animation and honour `prefers-reduced-motion`. GitHub proxies and caches images, so it is not live.

How: `scripts/build-pages.js` runs `recap()` for the repo owner (public data only) and renders the card. If the lookup is incomplete, label it so or keep the generic card. Keep `badge.svg` working for existing embeds.

Done when: the card renders on a real GitHub profile, desktop and phone, in both themes, and the daily workflow refreshes it.

## 2. Share to friends

- Link preview image and `og:`/`twitter:` tags. There are none today. Crawlers run no JavaScript, so on static hosting every `?user=` link shows the same preview. Start with one great static preview.
- A 9:16 story image next to the square cover.
- A native share button (`navigator.share`) with copy-link fallback.
- "Make yours" on the last slide.
- Later, server only: a preview per user. Needs PNG rendering, which conflicts with having no dependencies.

Done when: a link pasted into the chats the owner uses shows the preview.

## 3. The yearly check

- In January the year defaults to the new, nearly empty one. Default to the previous year until about March.
- Compare with last year (commits, streak, top project).
- Let the cover slide play as a reveal, with the beat optional.
- Keep each year's card at its own URL (`card-2026.svg`) so old mixes stay.

## 4. The subdomain

| Option | Gets | Costs |
| --- | --- | --- |
| A. DNS to GitHub Pages | The domain, nothing to run | No one-click sign-in |
| B. Server hosts UI and sign-in (recommended if sign-in is wanted) | One-click private mix for the owner | Service, GitHub App, nginx site |

Either way, set `pushprint-owner` and update README badge links. Check that old `github.io` links still arrive.

For B, keep public recaps **in the visitor's browser**, as on Pages. Today Node mode runs them on the server (`/api/recap`): all friends share one IP's GitHub limit, and **Continue scan** is disabled. Serving the browser path and dropping `/api/recap` on the hosted copy fixes both and removes the main abuse surface.

## Security check (code read 2026-12-03)

Fix before hosting. Pages is not affected by any of these.

| # | Severity | Finding |
| --- | --- | --- |
| 1 | High | `GET //` crashes the server: `new URL(request.url, …)` throws outside any `try` (`server.js:82`). Reproduced locally on Node 20; not yet run on 24. |
| 2 | Medium | Pending logins (`states`) grow without limit. |
| 3 | Medium | Any GitHub user who signs in gets a stored session and token. Refuse non-owners at the callback. |
| 4 | Medium | Listens on `0.0.0.0`. Default to `127.0.0.1`. |
| 5 | Medium | `/api/recap` is unlimited and can spend the server's `GITHUB_TOKEN`. Remove it when hosted, or limit in nginx and set no token. |
| 6 | Low | Sibling subdomains are same-site. Use `__Host-` cookie names so another app on the domain cannot plant them. Needs `Secure`, so keep plain names on localhost. |
| 7 | Low | No `Content-Security-Policy`, `X-Content-Type-Options`, `frame-ancestors` or HSTS. |
| 8 | Low | Logout drops the session but does not revoke the token at GitHub. |

Looked sound: state and PKCE checks, `HttpOnly` cookie, origin check on private `POST`, `no-store`, escaping of GitHub text through `clean()` in the parts read, public lookups refusing private sources.

Not covered: all of `app.js` and `style.css` line by line, a live GitHub sign-in, anything on the box.

Hosting details live with the server's own notes, not in this repository.

## 6. Account linking and accuracy (raised by the owner 2026-12-03, under consideration)

If linking is open to everyone, it replaces the owner-only recommendation above and drops "refuse non-owners" (finding 3). It then needs: a GitHub App anyone can install, tests that one user cannot read another's data, token revocation on disconnect, a short privacy note, and no database (a once-a-year visit can sign in again).

**Counting today:** commit search (public default branches, may lag, 1,000 per query), up to six named sources, up to 12 private repos, 2,000 commits per directly scanned source.

**Proposed layers**, none yet tested:

1. **Headline:** GitHub's GraphQL `contributionsCollection`, the data behind the profile graph: daily calendar, commit total, per-repo counts (100 repos at most), restricted count. Needs a token, which CI and a linked account have.
2. **Tracklist:** list commits repo by repo for those repos plus the ones the user granted.
3. **Extra:** branches and forks the profile does not count, shown as a separate number.

Show the result as "listed X of Y that GitHub counts", with reasons for the gap.

To verify before building: what a GitHub App user token returns for private repos; how unlinked author emails are treated; whether direct scans miss work rebased after January 3 (`since`/`until` appear to filter by commit date while the app filters by author date).

**First step:** run both methods for the owner's account for one year and compare with a local `git log`. Decide from the numbers.

## Order

0. The accuracy comparison above. The widget should not show a number before this.

1. Security fixes 1-4 with tests (worth doing even if never hosted).
2. Widget card.
3. Share: preview image, tags, story export, share button.
4. Yearly: default year, comparison, reveal.
5. Subdomain.

## Owner decisions

- A or B for the subdomain.
- Private mixes: owner-only (recommended) or everyone.
- Widget look: pick from two or three mockups before it is built.

## Other tools (READMEs read 2026-12-03; live sites not tried)

| Tool | Stars | Has that Pushprint lacks |
| --- | --- | --- |
| ishandeveloper/github-wrapped (last push 2022) | 412 | saved image report |
| neat-run/wrapped (last push 2023) | 298 | sign-in |
| PankajKumardev/Gitstory | 178 | GitHub and GitLab OAuth, private and org repos, story slides, archetypes, poster, share buttons |
| aftab-s/gitwrap | 9 | OAuth with private repo names masked, six card themes, reviews and issues |
| mikelane/git-rewind | 3 | read-only GitHub App, year-over-year, time of day |
| japperJ/github-year-in-review | 0 | contribution calendar; explains why commit totals differ |
| ArkaKhorchidian/codewrapped | 2 | local git history, lines changed |
| CistelicanCatalin/profile-cards | not checked | animated README cards built by Actions, private counts |

Common elsewhere and missing here: contribution calendar, reviews and issues, year-over-year, link and profile cards.
Not seen in those READMEs: a dated commit-by-commit tracklist, a stated gap between listed and counted commits. That is the edge to build on.
A read-only GitHub App is not unique (git-rewind has it).

## Build progress (2026-12-03, historical: current state is in HANDOFF.md)

Done (12 tests pass on Node 24):

- Security findings 1-8 below are fixed. The `//` crash has a test. `/api/recap` is removed; public recaps run in the browser.
- `PUSHPRINT_PRIVATE=owner|anyone`, default `owner`.
- GitHub contribution figures beside the listed count; direct scans of up to ten repos with a gap.
- Profile card, dark and light, two years. Built locally from real data and looked at.
- Link preview tags and `og.png`, story PNG, native share, default year, year-over-year line, cover animation.

Not done:

- Anonymous visitors get no contribution figures, gap scans or year-over-year: GitHub needs a token.
- Story PNG, share button, contribution figures in the UI and `anyone` mode have not been tried in a real browser or with a real sign-in.
- The since/until date question for direct scans is unverified.
- Per-user link previews.
- Per-user cards and badges on the server, open sign-in with a privacy step (2026-12-03). Server redeploy, GitHub App registration and a real sign-in: in progress.
