<div align="center">

# Pushprint

**Your code. On record.**

A year of GitHub commits, pressed into a mixtape.

<a href="https://pushprint.flyboybyte.com/recap/flyboy-byte">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="https://pushprint.flyboybyte.com/card/flyboy-byte.svg?theme=light">
    <img src="https://pushprint.flyboybyte.com/card/flyboy-byte.svg" alt="Play the flyboy-byte public Pushprint mix" width="495">
  </picture>
</a>

[Play the sample](https://pushprint.flyboybyte.com/recap/sample?demo=1) · [Make my mix](https://pushprint.flyboybyte.com/) · [Download the Node server](https://github.com/flyboy-byte/pushprint/releases)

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

## Run your own copy

Use the [Node release and deployment guide](docs/DEPLOY.md) for sign-in and per-user cards, or publish the dependency-free static build with GitHub Pages.

### Fork and publish on Pages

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

After connecting, open your recap and switch the cover from **Public** to **With private** to include authorized private repositories for that year. Both versions save and share the same way; pictures and notes from a private mix can name private work, so look them over before posting. Share links, cards and badges stay public.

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
| `GITHUB_TOKEN` | Optional public-only token for widget counts and full anonymous mixes. The cards still show the cover artwork without it. |
| `HOST`, `PORT` | Listen address. Defaults to `127.0.0.1:3000`; put a TLS proxy in front for public use. |

Run `npm start` with those server variables. Pushprint checks the signed-in account and gets private history from repos that the user and the installation can both read. A mix includes up to 50 of those repos, ordered by most recent push.

For a public deployment, set the repository **Actions variable** `PUSHPRINT_AUTH_URL` to the Node server’s HTTPS origin. Rebuild Pages and its **Connect GitHub** button will open the same Pushprint interface with GitHub App sign-in. Keep the client secret with Node. Use a loopback callback for local use when you don’t have a public backend.

The hosted server can build a full public mix with a signed-in user’s token or with the server’s public-only token for anonymous visitors. Pages runs the public lookup directly in the browser. The hosted card uses visibility-filtered public search, caches figures for six hours, and caps new lookups. The legacy OAuth App settings (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`) only sign a visitor in.

</details>

<details>
<summary>What the recap can see</summary>

With a token, Pushprint also reads GitHub's own contribution figures, shows them beside the listed count, and directly scans up to ten public repos where GitHub counts more commits than search returned. GitHub search covers indexed commits on public default branches. To fill gaps, add up to six public sources using `owner/repo` or `owner/repo@branch`. Private mixes add commits from the authorized repos’ default branches. The recap deduplicates by commit SHA, and the tracklist shows when a scan is incomplete or unavailable. On Pages, **Continue scan** reuses the loaded search pages and checks more date ranges if the first pass stopped early. Commit sizes are sampled and repository languages reflect available metadata.

</details>

## Pressings

The cover offers four looks: Original, '70s vinyl, '80s tape and Photocopy. The app, its beat, saved pictures and profile cards follow the one you pick (`pressing=seventies`, `cassette` or `zine` on a link or card URL). The wording on each picture slide changes with the size of your year, and a Listener type slide names how you played it.

## Put your mix on your profile

Open a public mix, then in **Liner Notes** choose **Copy README block** for that username and year. Paste it into the README of your profile repository. You can also start with this example. Replace `flyboy-byte` with your username. To pin a year, add it to the recap link and both image URLs.

```html
<a href="https://pushprint.flyboybyte.com/recap/flyboy-byte">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="https://pushprint.flyboybyte.com/card/flyboy-byte.svg?theme=light">
    <img src="https://pushprint.flyboybyte.com/card/flyboy-byte.svg" alt="My year on Pushprint" width="495">
  </picture>
</a>
```

There are four card styles, picked in **Liner Notes** or with `style=` on the image URL:

| Style | Shows |
| --- | --- |
| `record` (default) | Commits, active days, pull requests and a bar per month |
| `year` | A square per day, longest streak and biggest day |
| `week` | Commits by weekday |
| `tracks` | Your five busiest public repositories |

Cards use the same public figures as the mix. The hosted server builds them with its public-only `GITHUB_TOKEN` and keeps them for six hours; the first request for an account may show "Pressing this record" for a minute. A smaller badge with public PRs is at `https://pushprint.flyboybyte.com/badge/flyboy-byte.svg`.

A fork's Pages build also writes `card.svg`, `card-light.svg`, `card-<style>.svg`, `card-<year>.svg` and `badge.svg` for the fork owner, redrawn daily. Use them from your Pages URL if you would rather not depend on the hosted copy.

## Contribute

[Contributor guide](CONTRIBUTING.md) · [Agent instructions](AGENTS.md) · [Project handoff](docs/HANDOFF.md) · [Security](SECURITY.md)
