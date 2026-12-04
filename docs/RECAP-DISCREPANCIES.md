# 2026 hosted recap discrepancy log

**Status:** Open for investigation. Logged 2026-12-04 UTC.

**Report:** Mobile screenshots of the signed-in **public** mix for `@flyboy-byte`, year 2026. The first report covers Cover and Peak Volume. Follow-up screenshots compare Peak Volume and the Quarterly Tracklist at the same phone size. Values below are from that view unless identified as a separate public check. [Hosted 2026 recap](https://pushprint.flyboybyte.com/recap/flyboy-byte?year=2026)

## Priority — sign-in and private history

The screenshots show a connected account and a Cover that says “pressed from public GitHub activity.” The owner connects GitHub to see their private work in the recap. The report leaves repo access and the private mix entry point unverified.

The hosted public recap URL stays public when the viewer signs in. The current **Play my private mix** action is on the home screen and appears after the connected account has eligible repositories. The private mix reads authorized default-branch commit history, while **PRs opened** still uses public search and the Cover falls back to **Active days** in the review slot. [Connection and private entry point](../public/app.js#L140-L217) · [Recap metric sources](../public/github-recap.js#L164-L188)

A follow-up should make it clear, on the signed-in user's own recap, how to include private history for the selected year. A mix with access should identify what it includes, and the UI should explain when the app has no authorized private repositories. Verify the behavior with synthetic public and private repos, with and without permission. Keep share links, profile cards, and exports on the public mix, and label any metric that still counts only public activity.

## Observed

| Area | Evidence | What needs explaining |
| --- | --- | --- |
| Commit coverage | Cover and Peak Volume both show **2,558** listed commits against **2,722** GitHub-counted commits. The gap is **164**. | Compare author attribution, date boundaries, default-branch history, SHA deduplication, and any incomplete repo reads. Cause is unconfirmed. |
| Pull requests | Cover shows **—** for **PRs opened**. A separate check of the public 2026 card returned **459 public PRs opened**. | Check whether the signed-in PR lookup was unavailable, limited, or differently scoped. Keep the distinction between an unavailable result and a confirmed zero. |
| Reviews | Cover shows **0 Reviews**. | Verify the review source, visibility, and date range before treating zero as either correct or incorrect. The screenshots provide no independent review count. |
| Year-over-year wording | Cover shows **3,221 GitHub contributions** in 2026 and **5** in 2025. | Identify the contribution types, period, and access scope used for each year. Record these separately from commit counts. |
| Peak Volume wording | **November** shows **853** commits. Supporting stats show **141** active days, a **15-day** longest streak, and **176** commits on **Nov 8**. The heading describes the busiest month as being “of this sample.” | Verify these figures against the loaded dated commits and check that the copy makes clear this is a partial personal recap. |
| Mobile coverage footer | On the Cover screenshot, the sticky player controls cover the bottom of the coverage note in the captured viewport. The note fits above the controls in the Peak Volume screenshot. | Check whether users can scroll the entire Cover note into view and read it at phone-sized viewports. |
| Mobile player spacing | In the follow-up screenshots, **Peak Volume (2/5)** and **What You Shipped (3/5)** have the same top edge and progress-row position. The Back and Next controls sit about **80 screenshot pixels lower** on What You Shipped. Peak Volume has space below the card and the site footer begins to show. On What You Shipped, the controls sit against the bottom of the visible page. | Check the player’s bottom spacing and navigation position across this transition, with the longer Tracklist content and all quarters collapsed. |

## Separate public card check

The public card returned **3,224 public commit matches** and **459 public PRs opened** when checked on 2026-12-04 UTC. The public search match count and the recap’s deduplicated commit count measure different things. Card data can also be cached. Treat the card as an independent comparison point, particularly for the blank PR display. [Public 2026 card](https://pushprint.flyboybyte.com/card/flyboy-byte.svg?year=2026)

## Commit gap, checked 2026-12-04

A server-equivalent run with public data listed 2,568 against 2,732 counted (net 164), comparing GitHub's per-repo counts with direct reads:

- `flyboy-byte/budget`: 154 counted, 17 listed. Its only branch, `master`, holds 17 commits for 2026 by any author, so the other 137 are not there to list. A rewritten history is the likely reason (inferred).
- `tangency-labs/solidcore`: 59 counted, 19 listed. Side branches hold more of the account's commits than the default branch listing (one has 51); not fully checked.
- `flyboy-byte/flyboy-patches` (5 vs 0), `fencecraft` (372 vs 364) and `mini-golf` (16 vs 10): not checked.
- Several repos list more than GitHub counts, which offsets part of the gap.

## Reproduction notes

- Open the hosted 2026 public mix on a phone in a signed-in session. Record the Cover and Peak Volume values and which fields show zero, a dash, or a coverage note.
- Repeat while signed out. Record the effective data source, year, access scope, and approximate observation time for each surface before comparing figures.
- Use public or synthetic examples to reconcile mismatches. Keep credentials, private repository details, and raw authenticated responses out of the log.

## Triage notes

1. **Then check the blank PR count.** Both surfaces search for public PRs authored by the selected account and created in the selected year. The recap turns a failed lookup into an unavailable value, while the card uses a separate server lookup and can reuse a cached result. Record the signed-in lookup outcome before assigning a cause. A successful same-scope check should show a count, including a real zero, and an unavailable lookup should remain distinguishable. [Recap lookup](../public/github-recap.js#L164-L175) · [Card lookup](../lib/card.js#L12-L31)
2. **Account for the 164-commit difference.** The displayed ratio is 94.0%. Compare one public repository or a small set of public SHAs first, then check which rows were omitted by scan limits, dates, author matching, visibility, or deduplication. If a gap remains, the recap should identify the coverage it can substantiate. [Recap totals and coverage](../public/github-recap.js#L270-L281)
3. **Keep review and year-over-year comparisons separate.** The cover uses GitHub's profile review count and contribution calendar when those figures are available. Confirm which review activity counts, and compare the same time cutoff if evaluating 2026 against 2025. Use the loaded commit days to verify the month, peak day, and streak on Peak Volume. [GitHub profile totals](../public/github-recap.js#L89-L115) · [Peak Volume calculation](../public/app.js#L508-L524)
4. **Reproduce the 2/5 → 3/5 spacing change.** At one phone size, start on Peak Volume with the same scroll position and browser address bar state. Tap Next into What You Shipped with all quarters closed, then tap Back. Compare the progress row and the distance from the navigation controls to the bottom of the visible page. The two tracks should have consistent vertical framing and navigation placement. The longer tracklist and full coverage note should remain reachable by scrolling. Repeat with the address bar expanded and collapsed, then check the other tracks.
