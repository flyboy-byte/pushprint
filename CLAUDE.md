# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Read [AGENTS.md](AGENTS.md) first: it holds the product and privacy constraints, and wins over this file if they disagree. [CONTRIBUTING.md](CONTRIBUTING.md) has the manual checks per changed flow, [docs/HANDOFF.md](docs/HANDOFF.md) has current state, count/coverage definitions and open work, and [README.md](README.md) has setup and the server variables.

Pushprint turns a year of GitHub commits into a "mixtape". It is dependency-free Node and browser ES modules: no install step, bundler or linter. It requires Node 24 or newer (CI uses 24). If `node -v` is older, run `eval "$(fnm env)" && fnm use 24`.

## Commands

```sh
npm start                  # Node mode on localhost:3000 (PORT overrides)
npm run check              # syntax check only
npm test                   # node --test
npm run build:pages        # static site to dist/
node --test test/github-recap.test.js
node --test --test-name-pattern="private history"
```

To preview the Pages build, serve `dist/` under a `/pushprint/` subpath (recipe in CONTRIBUTING.md). Pushing to `main` deploys to the live site.

## Architecture

One UI runs in two modes:

| | Pages (public release) | Node (`server.js`) |
| --- | --- | --- |
| Mode detection | default | server injects `<base href="/">` and `<meta name="pushprint-mode" content="server">` into `index.html` |
| Recap runs in | the browser, calling GitHub directly | public: the same browser path; private: the server, via `/api/private` |
| Share URL | `?user=&year=` | `/recap/<user>?year=` |
| Private mix | fine-grained token held in tab memory | GitHub App session cookie; owner only unless `PUSHPRINT_PRIVATE=anyone` (set on the hosted copy) |
| Profile widgets | `card*.svg` for the repo owner, built daily from a full recap | `/card/<login>.svg`, `/badge/<login>.svg` for anyone, cached |

`public/github-recap.js` is the engine both modes import. `recap(github, username, year, token, sources, options)` takes the GitHub fetcher as an argument: `publicGitHub`/`githubForLookup` in `public/app.js` (page cache, rate-limit waits, abort; public recaps in both modes) or `github()` in `server.js`. Both fetchers must keep throwing errors with `status`, because the engine branches on it (403/429 stops pagination, 409 means an empty repo). The same injection is how tests mock GitHub.

Picture slides come from `moments()` in `public/bsides.js` and are drawn by `drawCard()` there, the same canvas for the slide and the saved PNG. `public/words.js` holds their wording and the listener types, `public/pressings.js` the four looks (also mirrored as CSS variables in `style.css`), and `public/profile-cards.js` the README card SVGs used by server, build and preview. `scripts/beats.js` regenerates the pressing loops (needs ffmpeg).

`public/app.js` builds the UI from template strings, so escape any GitHub or user text with `clean()`. Its `demo()` builds the sample mix by hand in the shape `recap()` returns; a change to that shape has to be made in both.

`scripts/build-pages.js` copies `public/` to `dist/`, optionally injects the `pushprint-auth` meta from `PUSHPRINT_AUTH_URL`, and writes `badge.svg` (`lib/card.js`) and the `card*.svg` profile cards (`public/profile-cards.js`; figures only when `GITHUB_TOKEN` is set). A server redeploy must include both `lib/` and `public/`.

## Adding files

- A new file in `public/` must also be added to the `assets` map in `server.js`, or Node mode returns 404 while Pages works.
- A new script must be added to the `check` script in `package.json`, which lists files by name.
- Asset paths stay relative so Pages works under a repository subpath.
