<div align="center">

# Pushprint

**Your code. On record.**

A year of GitHub commits, pressed into a mixtape.

![Node 24+](https://img.shields.io/badge/node-24%2B-19171d) ![No dependencies](https://img.shields.io/badge/dependencies-none-ddf681) ![Runs on Pages or Node](https://img.shields.io/badge/runs%20on-Pages%20or%20Node-c8b7fa)

[Play the sample](https://flyboy-byte.github.io/pushprint/?user=sample&demo=1) · [Make my mix](https://pushprint.flyboybyte.com/) · [Profile cards](#put-your-mix-on-your-profile) · [Run your own](#run-your-own-copy)

<img src="docs/images/desktop.jpg" alt="The player on the Peak volume slide: August was loud, with a level meter for each month and buttons to save the picture" width="80%">

</div>

Type a GitHub username, pick a year, and flip through it like a record: your first commit, your loudest month, the repo you could not leave alone, and what kind of listener that makes you. Every picture slide saves as a story or a post. The screenshots here are a real public year from the built-in sample.

---

## The run

<img src="docs/images/cards.jpg" alt="Eight slides: peak volume, signature day, longest streak, top repositories, weekend sessions, gold record, the year drawn around a record, and listener type">

| # | Slide | Shows |
| --- | --- | --- |
| 1 | Cover | Commits, pull requests, active days |
| 2 | Opening track | Your first commit of the year |
| 3–5 | Peak volume, week, day | Where the year got loud |
| 6–7 | Signature day, weekend sessions | When you show up |
| 8–9 | On repeat, the comeback | Longest streak, and the return after a break |
| 10 | Tracklist | Searchable repositories and dated commits by quarter |
| 11–12 | Heavy rotation, what you opened | Top repositories and public pull requests |
| 13 | Deep cuts | Languages and a sample of commit sizes |
| 14–15 | Gold record, the year pressed | Milestones, and every active day on one record |
| 16 | Listener type | One of eight, from The Marathon to Weekend DJ |
| 17 | Liner notes | Your notes, cover and story PNGs, all cards in one picture, Markdown |

A slide with nothing to say is left out, so no two years play the same. The wording changes with the size of each figure. Swipe, tap or use the arrow keys.

---

## Four pressings

<img src="docs/images/pressings.jpg" alt="The listener type card in four looks: Original, seventies vinyl, eighties tape and photocopy">

Pick a look on the cover: **Original**, **’70s vinyl**, **’80s tape** or **Photocopy**. The player, its instrumental loop, saved pictures and profile cards follow it. Add `pressing=seventies`, `cassette` or `zine` to a link to open it that way.

---

## Put your mix on your profile

<img src="docs/images/profile-cards.jpg" alt="Four profile card styles: record, year pressed, signature day and heavy rotation">

In **Liner Notes**, pick a style, then **Copy README block** and paste it into your profile repository. Or start here and swap in your username:

```html
<a href="https://pushprint.flyboybyte.com/recap/flyboy-byte">
  <picture>
    <source media="(prefers-color-scheme: light)"
      srcset="https://pushprint.flyboybyte.com/card/flyboy-byte.svg?theme=light">
    <img src="https://pushprint.flyboybyte.com/card/flyboy-byte.svg"
      alt="My year on Pushprint" width="495">
  </picture>
</a>
```

| On the image URL | Values |
| --- | --- |
| `style` | `record` (default), `year`, `week`, `tracks` |
| `theme` | `light`; leave out for dark |
| `pressing` | `seventies`, `cassette`, `zine` |
| `year` | Pin a year, for example `2026` |

Cards show public figures only. The server keeps them for six hours, so a first view may say “Pressing this record” for a minute. A small badge with your public pull requests is at `/badge/<login>.svg`.

> [!NOTE]
> The hosted copy is released separately from this repository. Card styles and pressings need server release 1.4.0 or newer; a fork’s Pages build writes `card.svg`, `card-<style>.svg` and `badge.svg` for its owner, redrawn daily.

---

## What is verified

| | Feature | Notes |
| --- | --- | --- |
| ✅ | Public mixes and the sample | Played on desktop and phone sizes |
| ✅ | GitHub sign-in and private mix | Used on a real phone with one account, on release 1.3.0 |
| 🚧 | Saving and sharing a private mix | Checked with stand-in data only |
| 🚧 | New slides, pressings and beats | Checked in headless Chrome, not yet on many devices |
| 🚧 | Second account, native share sheet | Not tried |

---

## Run your own copy

```sh
git clone https://github.com/flyboy-byte/pushprint.git
cd pushprint
npm start      # localhost:3000, Node 24 or newer, nothing to install
```

**On GitHub Pages:** fork, enable Actions, set **Settings → Pages → Source** to **GitHub Actions**, and run **Deploy Pushprint to GitHub Pages**. Public mixes work at once, and anyone can play a private mix with their own token.

**On a server**, for one-click sign-in and cards for any account: see the [release and deployment guide](docs/DEPLOY.md).

Run `npm test` and `npm run build:pages` before sending a change.

---

## Private mixes

Connect GitHub, open your own recap and switch the cover from **Public** to **With private**. Pictures and notes can then name private work, and the screen says so before you post. Share links, cards and badges stay public.

<details>
<summary><b>Connection options and server setup</b></summary>

After connecting, open your recap and switch the cover from **Public** to **With private** to include authorized private repositories for that year. Both versions save and share the same way; pictures and notes from a private mix can name private work, so look them over before posting. Share links, cards and badges stay public.

On the Pages-only build, **Connect GitHub** accepts a [short-lived fine-grained token](https://github.com/settings/personal-access-tokens/new). Anyone can include selected private repos of their own with **Contents: Read**. The token goes from the browser to GitHub only, with no server in between, and stays in the tab until reload or disconnect. That permission can read code in the selected repos; Pushprint uses it for commit history and line counts. Private mixes save and share like public ones; notes typed on them are not stored.

**Use one-click GitHub sign-in** by running the Node server and creating a [GitHub App](https://github.com/settings/apps/new). Give it **Contents: Read-only**, disable webhooks, set its callback to the server’s `/auth/callback` and its Setup URL to the server’s `/` with **Redirect on update** on. Choose **Only on this account** for an owner-only server, or **Any account** with `PUSHPRINT_PRIVATE=anyone` so each visitor can mix their own repos. Do not generate a private key: Pushprint never uses one.

| Server variable | Value |
| --- | --- |
| `GITHUB_APP_CLIENT_ID` | GitHub App client ID |
| `GITHUB_APP_CLIENT_SECRET` | GitHub App client secret, stored on the server |
| `GITHUB_REDIRECT_URI` | Registered callback, such as `http://localhost:3000/auth/callback` |
| `PUSHPRINT_OWNER` | Account allowed to use private mixes. Defaults to `flyboy-byte`. |
| `PUSHPRINT_PRIVATE` | `owner` (default), or `anyone` to let each signed-in account play only its own private mix. The GitHub App must then be installable by any account. |
| `GITHUB_APP_SLUG` | The App's name in its public URL (`github.com/apps/<slug>`), for the "choose repos" link. |
| `GITHUB_TOKEN` | Optional public-only token for profile cards, the badge and full anonymous mixes. Without it, cards show no figures. |
| `HOST`, `PORT` | Listen address. Defaults to `127.0.0.1:3000`; put a TLS proxy in front for public use. |

Run `npm start` with those server variables. Pushprint checks the signed-in account and gets private history from repos that the user and the installation can both read. A mix includes up to 50 of those repos, ordered by most recent push.

For a public deployment, set the repository **Actions variable** `PUSHPRINT_AUTH_URL` to the Node server’s HTTPS origin. Rebuild Pages and its **Connect GitHub** button will open the same Pushprint interface with GitHub App sign-in. Keep the client secret with Node. Use a loopback callback for local use when you don’t have a public backend.

The hosted server can build a full public mix with a signed-in user’s token or with the server’s public-only token for anonymous visitors. Pages runs the public lookup directly in the browser. Cards are built from the same public lookup, kept for six hours, one at a time and at most 20 new ones an hour. The legacy OAuth App settings (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`) only sign a visitor in.

</details>

<details>
<summary><b>What the recap can see</b></summary>

With a token, Pushprint also reads GitHub's own contribution figures, shows them beside the listed count, and directly scans up to ten public repos where GitHub counts more commits than search returned. GitHub search covers indexed commits on public default branches. To fill gaps, add up to six public sources using `owner/repo` or `owner/repo@branch`. Private mixes add commits from the authorized repos’ default branches. The recap deduplicates by commit SHA, and the tracklist shows when a scan is incomplete or unavailable. On Pages, **Continue scan** reuses the loaded search pages and checks more date ranges if the first pass stopped early. Commit sizes are sampled and repository languages reflect available metadata.

</details>

## Contribute

[Contributor guide](CONTRIBUTING.md) · [Agent instructions](AGENTS.md) · [Project handoff](docs/HANDOFF.md) · [Security](SECURITY.md)
