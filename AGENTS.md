# Working on Pushprint

Read the [README](README.md) for the product and setup, [CONTRIBUTING](CONTRIBUTING.md) for the development workflow, and the [handoff](docs/HANDOFF.md) for architecture, decisions, and open work.

## Keep the two modes working

- GitHub Pages is the public release. It must build and run as static files under a repository subpath, with relative assets and URL query parameters for shareable public mixes. Test a clean visit and a reload of a shared link.
- The Node server serves the same UI and recap engine. It provides the OAuth callback and owner-only private API when configured. Pages needs no OAuth credentials for public recaps or the sample.
- Keep recap normalization in `public/github-recap.js` so the browser and Node agree. `public/app.js` owns the player, UI state, and exports. `server.js` owns server-side authentication and access checks.
- Keep setup easy for forks. A Pages deployment needs no configuration. Node deployments have explicit owner settings.

## Preserve the experience

- Pushprint is a five-track mixtape built around projects and dated commits. Use other repos for feature ideas and build them into this flow. After the five tracks come B-sides (owner's decision, 2026-12-04): one moment per card, each saveable as a picture on public mixes. Keep the five tracks as they are.
- **What you shipped** opens with all quarters and repos collapsed. Opening a quarter or filtering repos should leave individual repo histories closed until selected.
- Keep the first playback action within reach on mobile. Preserve keyboard and touch navigation, optional audio, the sample mix, and public PNG and Markdown exports.
- Keep partial coverage visible. Search matches count repository-and-SHA pairs; the recap total counts unique SHAs. A badge or chart should label the metric it actually measures.

## Protect private data

- On Pages anyone may play a private mix with their own token (owner's decision, 2026-12-03). The token and private data go between the visitor's browser and GitHub only: add no server, analytics or third-party request to that path, and keep the page's content security policy. The Node server is owner-only unless `PUSHPRINT_PRIVATE=anyone` is set (the hosted copy sets it). Each account then gets only its own mix; the sign-in dialog states what the App can read, and that text must stay true. Sessions stay in memory only. Node additionally requires a GitHub App session and checks the intersection of the user's and the app installation's repository access. Public repo inputs stay public even when the caller is authenticated.
- Cards and badges show public figures only: never a private repo name.
- Keep private results out of share URLs, PNGs, Markdown exports, saved notes, build artifacts, and the public badge. Keep browser tokens in tab memory and OAuth credentials and tokens on the server.
- Use synthetic credentials and repositories in tests. Keep secrets and real private commit data out of fixtures, logs, screenshots, and commits.

## Finish changes

Run `npm run check`, `npm test`, and `npm run build:pages`. Follow the [manual checks](CONTRIBUTING.md#verify-the-changed-flow) for UI and deploy changes. When publishing, verify the Actions result and the actual Pages URL. Update the handoff when a decision, deploy assumption, or known limitation changes.
