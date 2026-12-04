<div align="center">

<img src="public/cover.webp" alt="An orange record sleeve and a black vinyl record on a lavender backdrop" width="300">

# Pushprint

**Your code. On record.**

A year of GitHub commits, pressed into a five-track mixtape.

[Play the sample mix](https://flyboy-byte.github.io/pushprint/?user=sample&demo=1) · [Make your own](https://flyboy-byte.github.io/pushprint/)

[![Deploy to GitHub Pages](https://github.com/flyboy-byte/pushprint/actions/workflows/pages.yml/badge.svg)](https://github.com/flyboy-byte/pushprint/actions/workflows/pages.yml)

</div>

## On the record

| Track | What you get |
| --- | --- |
| Cover | Your commit total, pull requests, and active days |
| Peak Volume | Your busiest month, biggest day, and longest streak |
| Tracklist | Repositories and dated commits, grouped by quarter |
| Deep Cuts | Project languages and a sample of commit sizes |
| Liner Notes | Your own notes, a square cover PNG, and a Markdown tracklist |

Enter a GitHub username and pick a year. Turn on the instrumental loop from the player and use the arrow keys or swipe to move between tracks.

## Make it yours

1. Fork this repo and enable Actions in your fork.
2. Set **Settings → Pages → Source** to **GitHub Actions**.
3. Run **Deploy Pushprint to GitHub Pages** from the Actions tab. Future pushes to `main` build and deploy automatically.

The public mix works as soon as Pages is live. Edit the copy and cover in `public/` to make the fork your own. The private mix is available to the account matching the Pages hostname. For a custom domain, set `pushprint-owner` in [`public/index.html`](public/index.html).

**Run locally** with Node.js 24 or newer.

```sh
npm start
npm test
```

Open [localhost:3000](http://localhost:3000). Run `npm run build:pages` to build the static site to `dist/`.

<details>
<summary>Account connection and private mixes</summary>

On Pages, **Connect GitHub** accepts a [short-lived fine-grained token](https://github.com/settings/personal-access-tokens/new). Public lookups work with public read access. For the owner’s private mix, select the repos in GitHub’s token settings and grant **Contents: Read**. Pushprint verifies the account, then offers one button to play a private mix with up to 12 accessible private repos, ordered by most recent push.

The browser sends the token directly to GitHub and clears it on reload or disconnect. Private mixes stay in the current tab without share links, exports, or saved notes.

The optional Node server also supports the GitHub OAuth redirect flow. Register an OAuth app with `/auth/callback` on the Node server’s URL and set `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, and `GITHUB_REDIRECT_URI` on that server.

</details>

<details>
<summary>What the recap can see</summary>

GitHub search covers indexed commits on public default branches. To fill gaps, add up to six public sources using `owner/repo` or `owner/repo@branch`. Private mixes add commits from the authorized repos’ default branches. The recap deduplicates by commit SHA, and the tracklist shows when a scan is incomplete or unavailable. Commit sizes are sampled and repository languages reflect available metadata.

</details>
