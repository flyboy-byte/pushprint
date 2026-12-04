# Run the Pushprint backend

GitHub Pages is the static edition. The Node release serves the recap UI, GitHub App sign-in, private mixes, and themed SVG cards. It runs on Node.js 24 or newer and has no dependency install step.

## Install a release

Download the `pushprint-server-v1.3.0.tar.gz` archive and its matching `.sha256` file from [GitHub Releases](https://github.com/flyboy-byte/pushprint/releases). Use the filenames for the version you downloaded.

```sh
sha256sum -c pushprint-server-v1.3.0.tar.gz.sha256
tar -xzf pushprint-server-v1.3.0.tar.gz
cd pushprint-server-v1.3.0
npm start
```

Check [localhost:3000/healthz](http://localhost:3000/healthz) and open [the local sample](http://localhost:3000/recap/sample?demo=1). A fresh install can serve the player and themed cover artwork immediately. The card shows public figures when `GITHUB_TOKEN` has access to public GitHub search.

## Configure the hosted service

Run it behind a TLS reverse proxy with the Node listener on loopback. Add your GitHub App callback and read-only repo permissions using [the README setup](../README.md#account-connection-and-private-mixes).

| Setting | Use |
| --- | --- |
| `HOST=127.0.0.1`, `PORT=3000` | Default listener behind the TLS proxy. |
| `GITHUB_TOKEN` | Optional server credential for public widget counts and anonymous full mixes. Use a dedicated read-only credential with public access. |
| `GITHUB_APP_CLIENT_ID`, `GITHUB_APP_CLIENT_SECRET` | GitHub App OAuth credentials, held by Node. |
| `GITHUB_REDIRECT_URI` | Exact HTTPS callback, for example `https://pushprint.flyboybyte.com/auth/callback`. |
| `GITHUB_APP_SLUG` | GitHub App slug used for the repository selection link. |
| `PUSHPRINT_OWNER`, `PUSHPRINT_PRIVATE` | `owner` is the default. `anyone` enables a separate private mix for each signed-in App user. |

Store the values in the service manager’s environment or a restricted environment file. Keep the environment file outside the release directory and web root. Configure proxy logs to omit OAuth callback query strings, authorization headers, and cookies. Exclude `/api/` and `/auth/` from proxy caching. Public SVGs set their own cache lifetime.

An example systemd unit, with the install linked at `/opt/pushprint/current` and a dedicated `pushprint` service account:

```ini
[Unit]
Description=Pushprint
After=network.target

[Service]
Type=simple
User=pushprint
WorkingDirectory=/opt/pushprint/current
EnvironmentFile=/etc/pushprint/pushprint.env
ExecStart=/usr/bin/node --use-env-proxy server.js
Restart=on-failure
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
```

Adjust the Node binary to the installed Node 24 executable. Sessions live in memory, so service restarts require visitors to sign in again.

## Upgrade and verify

Pages and scripts are served with `Cache-Control: no-cache`, so a reload picks up a new release.

Install each release in its own directory. Point the service at the new directory, restart, then verify:

1. `/healthz` returns `200` and `ok`.
2. A public recap and the sample load on the HTTPS origin.
3. `/card/flyboy-byte.svg` and its `?theme=light` variant return SVGs with the cover artwork. Use your own username for a fork.
4. The GitHub App sign-in, repo selection, private mix, and disconnect work with the intended accounts. Check that the private response sends `Cache-Control: no-store` and that signed-out visitors cannot access it.

To roll back, restore the previous release directory and restart the service. The site and GitHub’s image proxy can briefly retain a cached SVG after a restart. Give the README image URL a new version query value if you need to refresh the proxy’s copy.

## Build a release asset

After versioning `package.json` and tagging the tested commit, run:

```sh
npm run check
npm test
npm run build:pages
npm run package:server -- v1.3.0
```

The packaging command uses Git, Node, and `sha256sum`. It archives a fixed list of files from the tag. Upload the archive and checksum from `release/` to the GitHub release for that tag, or run **Publish Pushprint backend release** from the Actions tab with the tag. That workflow checks, packages, and publishes the tagged code.
