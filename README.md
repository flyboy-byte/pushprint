<div align="center">

<img src="public/cover.webp" alt="An orange record sleeve and a black vinyl record on a lavender backdrop" width="300">

# Pushprint

**Your code. On record.**

A year of GitHub commits, pressed into a five-track mixtape.

[Live site](https://flyboy-byte.github.io/pushprint/) · [Play the sample mix](https://flyboy-byte.github.io/pushprint/?user=sample&demo=1)

[![Play the public flyboy-byte mix](https://flyboy-byte.github.io/pushprint/badge.svg)](https://flyboy-byte.github.io/pushprint/?user=flyboy-byte)

[![Deploy to GitHub Pages](https://github.com/flyboy-byte/pushprint/actions/workflows/pages.yml/badge.svg)](https://github.com/flyboy-byte/pushprint/actions/workflows/pages.yml)

</div>

## On the record

| Track | What you get |
| --- | --- |
| Cover | Your commit total, pull requests, and active days |
| Peak Volume | Your busiest month, biggest day, and longest streak |
| Tracklist | Searchable repositories and dated commits, grouped by quarter |
| Deep Cuts | Your most active project, languages, and a sample of commit sizes |
| Liner Notes | Your own notes, a square cover PNG, and a Markdown tracklist |

Enter a GitHub username and pick a year. Turn on the instrumental loop from the player and use the arrow keys or swipe to move between tracks.

## Make it yours

1. Fork this repo and enable Actions in your fork.
2. Set **Settings → Pages → Source** to **GitHub Actions**.
3. Run **Deploy Pushprint to GitHub Pages** from the Actions tab. Future pushes to `main` build and deploy automatically.

The public mix works as soon as Pages is live. Edit the copy and cover in `public/` to make the fork your own. Anyone can play their own private mix by connecting a token.

**Run locally** with Node.js 24 or newer.

```sh
npm start
npm test
```

Open [localhost:3000](http://localhost:3000). Run `npm run build:pages` to build the static site to `dist/`.

## Account connection and private mixes

<details>
<summary>See connection options and setup</summary>

On the Pages-only build, **Connect GitHub** accepts a [short-lived fine-grained token](https://github.com/settings/personal-access-tokens/new). Anyone can include selected private repos of their own with **Contents: Read**. The token goes from the browser to GitHub only, with no server in between, and stays in the tab until reload or disconnect. That permission can read code in the selected repos; Pushprint uses it for commit history and line counts. Private mixes have no share links, exports, or saved notes.

**Use one-click GitHub sign-in** by running the Node server and creating a [GitHub App](https://github.com/settings/apps/new). Give it **Contents: Read-only**, disable webhooks, set its callback to the server’s `/auth/callback` and its Setup URL to the server’s `/` with **Redirect on update** on. Choose **Only on this account** for an owner-only server, or **Any account** with `PUSHPRINT_PRIVATE=anyone` so each visitor can mix their own repos. Do not generate a private key: Pushprint never uses one.

| Server variable | Value |
| --- | --- |
| `GITHUB_APP_CLIENT_ID` | GitHub App client ID |
| `GITHUB_APP_CLIENT_SECRET` | GitHub App client secret, stored on the server |
| `GITHUB_REDIRECT_URI` | Registered callback, such as `http://localhost:3000/auth/callback` |
| `PUSHPRINT_OWNER` | Account allowed to use private mixes. Defaults to `flyboy-byte`. |
| `PUSHPRINT_PRIVATE` | `owner` (default), or `anyone` to let each signed-in account play only its own private mix. The GitHub App must then be installable by any account. |
| `GITHUB_APP_SLUG` | The App's name in its public URL (`github.com/apps/<slug>`), for the "choose repos" link. |
| `GITHUB_TOKEN` | Optional read-only token for `/card/<login>.svg` and `/badge/<login>.svg`. Needs no repository access. Without it those show a placeholder. |
| `HOST`, `PORT` | Listen address. Defaults to `127.0.0.1:3000`; put a TLS proxy in front for public use. |

Run `npm start` with those server variables. Pushprint checks the signed-in account and gets private history from repos that the user and the installation can both read. A mix includes up to 50 of those repos, ordered by most recent push.

For a public deployment, set the repository **Actions variable** `PUSHPRINT_AUTH_URL` to the Node server’s HTTPS origin. Rebuild Pages and its **Connect GitHub** button will open the same Pushprint interface with GitHub App sign-in. Keep the client secret with Node. Use a loopback callback for local use when you don’t have a public backend.

Public recaps run in the visitor’s browser in both modes. The server uses `GITHUB_TOKEN` only for cards and badges: figures are cached for six hours and lookups are capped at 60 a minute. The legacy OAuth App settings (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`) only sign a visitor in.

</details>

<details>
<summary>What the recap can see</summary>

With a token, Pushprint also reads GitHub's own contribution figures, shows them beside the listed count, and directly scans up to ten public repos where GitHub counts more commits than search returned. GitHub search covers indexed commits on public default branches. To fill gaps, add up to six public sources using `owner/repo` or `owner/repo@branch`. Private mixes add commits from the authorized repos’ default branches. The recap deduplicates by commit SHA, and the tracklist shows when a scan is incomplete or unavailable. On Pages, **Continue scan** reuses the loaded search pages and checks more date ranges if the first pass stopped early. Commit sizes are sampled and repository languages reflect available metadata.

</details>

## Put your mix on your profile

Anyone can use the hosted card. Replace `octocat` with your username; add `?year=2025` to pin a year.

```html
<a href="https://pushprint.flyboybyte.com/recap/octocat">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="https://pushprint.flyboybyte.com/card/octocat.svg?theme=light">
    <img src="https://pushprint.flyboybyte.com/card/octocat.svg" alt="My year on Pushprint" width="495">
  </picture>
</a>
```

A smaller badge is at `https://pushprint.flyboybyte.com/badge/octocat.svg`. Private repositories never appear on either.

A fork's Pages build draws the same card for the fork owner. The animated record card shows the year's contributions, active days, longest streak and top public repo. The Pages workflow redraws it daily from the figures behind your profile graph. `card-2026.svg` pins a year.

```html
<a href="https://flyboy-byte.github.io/pushprint/?user=flyboy-byte">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="https://flyboy-byte.github.io/pushprint/card-light.svg">
    <img src="https://flyboy-byte.github.io/pushprint/card.svg" alt="My year on Pushprint" width="495">
  </picture>
</a>
```

For the smaller badge, copy this. For a fork, substitute your Pages URL and GitHub username. The badge links to public activity and works for visitors without a connection. The Pages workflow refreshes the public pull-request count daily.

```md
[![Play my Pushprint mix](https://flyboy-byte.github.io/pushprint/badge.svg)](https://flyboy-byte.github.io/pushprint/?user=flyboy-byte)
```

## Contribute

[Contributor guide](CONTRIBUTING.md) · [Agent instructions](AGENTS.md) · [Project handoff](docs/HANDOFF.md)
