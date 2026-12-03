# Pushprint

Pushprint turns a public GitHub year into a mixtape. Play through the busiest month, quarterly project tracks with dated commits, languages, and sampled commit sizes. Add local liner notes and export a square PNG cover or a Markdown tracklist.

## Run locally

Use Node.js 24 or newer. Run `npm start` and visit http://localhost:3000. The sample mix works without GitHub access.

## Enable GitHub sign-in

Create a GitHub OAuth App with the app's public URL as its homepage and its `/auth/callback` URL as its authorization callback. Set these environment variables on the server and restart it.

| Variable | Value |
| --- | --- |
| `GITHUB_CLIENT_ID` | OAuth app client ID |
| `GITHUB_CLIENT_SECRET` | OAuth app client secret |
| `GITHUB_REDIRECT_URI` | Full registered callback URL, such as `http://localhost:3000/auth/callback` |

GitHub sign-in loads the connected account and uses its token for API requests. The app requests `read:user` and looks up public activity. Sessions expire after eight hours or on restart. An optional server-side `GITHUB_TOKEN` can increase quotas for signed-out lookups.

Live data uses GitHub's public search index, which may lag or omit work. Recap totals count unique loaded commit hashes. If a hash appears in multiple repositories, the recap prefers a non-fork, then a repository owned by the selected account. High-volume lookups split the year into quarters and split dense quarters into months. The tracklist includes every repository and commit returned by those requests and reports partial coverage when the query budget or GitHub limits leave gaps. GitHub commit search covers indexed public default branches. Language figures count matching owned repositories by primary language. Commit size figures use up to eight sampled commits. Liner notes stay in the current browser and go into the Markdown export.

Run `npm run check` for syntax checks.

## GitHub Pages

GitHub Actions runs the Node checks, builds the static site to `dist/`, and deploys it from `main`. In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**. You can also run the Pages workflow manually from the Actions tab.

The Pages build fetches public activity directly from GitHub, so unauthenticated API limits apply. GitHub sign-in and server-side tokens require hosting the Node server separately. The sample mix and exports work on Pages.
