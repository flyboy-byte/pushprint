# Backend release security review

Reviewed for v1.0.0 on 2026-12-04. Scope covered the Node server, shared GitHub data flows, static widget build, and read-only HTTP checks of the deployed public recap and card routes. This was a code review and regression-test pass, with no access to VPS configuration or live private credentials.

| Finding | Release treatment |
| --- | --- |
| Cacheable cards used GraphQL profile aggregates. Those aggregates can reflect a credential's visibility or opted-in restricted activity. | Both widget modes use REST searches qualified with `is:public`. The card distinguishes indexed commit matches from unique commits. Missing or incomplete counts are omitted. |
| Anonymous full mixes could serialize GraphQL aggregates read with the server credential. | Anonymous mixes and newly generated sample snapshots suppress those aggregates. Public repo discovery can still use explicitly public repo metadata. Repo history also checks visibility before scanning. |
| Repeated asset requests could duplicate GitHub queries, and signed-in mix builds had no concurrency cap. | Identical widget requests share an in-flight lookup. Widget lookups have a separate budget. Full mixes are bounded globally, with at most one build per signed-in session and a separate anonymous cap. |
| Logout could accept a cross-origin POST from a same-site sibling. | Browser requests with an Origin header must match the configured site to disconnect. Added a regression test. |
| The static preview URL accepted credentials and query parameters. | Build configuration now rejects credentials, queries, and fragments in the canonical site URL. |
| Backend installation, rollback, and reporting had no single entry point. | Added a release archive and checksum, a health route, deploy and rollback instructions, and a private reporting policy. |

## Existing controls verified

- GitHub App OAuth uses state and PKCE, opaque HttpOnly sessions, Secure host cookies for HTTPS deployment, no-store on private endpoints, and session checks at the end of the private build. GitHub tokens are revoked on a best-effort basis when signing out.
- Private repo selection uses installations available to the signed-in account. Public source input only accepts public repository history. Pages tokens stay in tab memory.
- The card SVG escapes text, embeds its assets, and has a response CSP that disallows scripts and external requests. The production routes returned SVG content with `nosniff` during read-only checks.

## Still to verify on the host

- Deploy the tagged archive, then check HTTPS, headers, callback log redaction, proxy cache bypass for session endpoints, and the OAuth consent and logout path with real accounts. The repo tests use synthetic credentials.
- Keep edge-level rate limits for sign-in and expensive routes. App limits are in memory and apply per process. Multi-process or multi-host deployment needs an independent shared limit and a session strategy.
- GitHub private vulnerability reporting was disabled when checked for this release. The reporting policy describes how to request a private channel.
- The repository has font license notices. A project-level license has not been selected.
- Keep the Node runtime and CI actions on supported versions. The server ships no npm dependencies. Review runtime, proxy, and CI updates separately from dependency scans.
