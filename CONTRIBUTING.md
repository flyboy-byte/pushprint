# Contributing to Pushprint

Pushprint is a dependency-free Node and browser JavaScript app. Use Node.js 24 or newer and start from the current `main` branch.

## Run the app

```sh
npm start
```

Open [localhost:3000](http://localhost:3000) for Node mode. Public lookups and the sample are available with no configuration. For GitHub App sign-in, follow [Account connection and private mixes](README.md#account-connection-and-private-mixes).

To check the actual Pages mode, serve `dist/` with a static HTTP server after running the build. Use a repository-style subpath to catch broken relative assets and links. For example, with Python installed:

```sh
npm run build:pages
preview_dir="$(mktemp -d)"
cp -R dist "$preview_dir/pushprint"
python3 -m http.server 4173 --directory "$preview_dir"
```

Open [localhost:4173/pushprint/](http://localhost:4173/pushprint/). The file server can be stopped with Ctrl+C. `dist/` is generated and ignored by Git.

## Verify the changed flow

```sh
npm run check
npm test
npm run build:pages
```

The built-in tests cover direct branch scans, deduplication, private repository boundaries, and the GitHub App callback using mocked GitHub responses. For browser changes, also exercise the affected path:

| Area | What to verify |
| --- | --- |
| Public recap | Play the sample, enter a username and year, and reload a copied Pages URL under `/pushprint/`. Check the cover and Markdown downloads, and that public liner notes survive reload. Paste the profile README block into a preview and verify both theme URLs, the username, and the selected year. |
| Tracklist | Navigate to **What you shipped**. All quarters and repo histories start closed. Opening one quarter leaves repos closed. Search by repo or owner and check the empty state. |
| Coverage | Exercise a capped or rate-limited search. **Continue scan** should reuse fetched pages, preserve the visible recap while scanning, and stop cleanly on **Stop scan** or navigation. Check that matches and unique commits stay distinct. |
| Mobile player | At 411×777 and 360×640, every slide’s player is the same size, **Play mix** shows on the first screen, both save buttons show on every picture slide, and the tracklist scrolls to the end. Try swipe, keyboard navigation, and the soundtrack in each pressing. |
| Private mix | Check two accounts with synthetic credentials. Sign in from a recap pinned to an older year. Switch the cover to With private and back for the same year. Check that someone else’s recap offers no private switch, the public route cannot read a private repo, and private details stay out of URLs and browser storage, notes included. |
| Desktop player | At 1280×800, the player keeps one size across all slides and picture slides show the card beside its buttons without scrolling. |
| Pressings and cards | Switch all four on the cover, save a picture in one, and open `/card/<login>.svg` with each `style`. Drawing has no tests: look at it. |
| Fork and deploy | Build with no auth origin and with a test HTTPS `PUSHPRINT_AUTH_URL`. Check relative assets, the public badge, and that callback settings affect only the configured deployment. |

## Open a contribution

Keep the change scoped to the behavior being fixed. In the PR description, state what changed, how you tested it, and any GitHub permission, rate-limit, or data-coverage caveats. Include a mobile screenshot when a layout changes and a synthetic fixture when reproducing an auth or private-repo issue.

## Release to GitHub Pages

[`.github/workflows/pages.yml`](.github/workflows/pages.yml) checks, tests, builds, and deploys from `main`. It can also be run manually and on its daily badge-refresh schedule. For a new fork, enable Actions and choose **GitHub Actions** as the Pages source. If a pushed revision has no workflow run, dispatch **Deploy Pushprint to GitHub Pages** from the Actions tab.

After deployment, check the public home page, a shared sample link, and `badge.svg`. The deployment is verified when the live site serves the expected version. Keep implementation status and setup blockers in the [handoff](docs/HANDOFF.md).
