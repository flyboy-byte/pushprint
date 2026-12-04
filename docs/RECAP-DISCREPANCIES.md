# 2026 hosted recap discrepancy log

**Status:** Open for investigation. Logged 2026-12-04 UTC.

**Report:** Mobile screenshots of the signed-in **public** mix for `@flyboy-byte`, year 2026. The report covers the Cover and Peak Volume tracks. Values below are from that view unless identified as a separate public check. [Hosted 2026 recap](https://pushprint.flyboybyte.com/recap/flyboy-byte?year=2026)

## Observed

| Area | Evidence | What needs explaining |
| --- | --- | --- |
| Commit coverage | Cover and Peak Volume both show **2,558** listed commits against **2,722** GitHub-counted commits. The gap is **164**. | Compare author attribution, date boundaries, default-branch history, SHA deduplication, and any incomplete repo reads. Cause is unconfirmed. |
| Pull requests | Cover shows **—** for **PRs opened**. A separate check of the public 2026 card returned **459 public PRs opened**. | Check whether the signed-in PR lookup was unavailable, limited, or differently scoped. Keep the distinction between an unavailable result and a confirmed zero. |
| Reviews | Cover shows **0 Reviews**. | Verify the review source, visibility, and date range before treating zero as either correct or incorrect. The screenshots provide no independent review count. |
| Year-over-year wording | Cover shows **3,221 GitHub contributions** in 2026 and **5** in 2025. | Identify the contribution types, period, and access scope used for each year. Record these separately from commit counts. |
| Peak Volume wording | **November** shows **853** commits. Supporting stats show **141** active days, a **15-day** longest streak, and **176** commits on **Nov 8**. The heading describes the busiest month as being “of this sample.” | Verify these figures against the loaded dated commits and check that the copy makes clear this is a partial personal recap. |
| Mobile coverage footer | On the Cover screenshot, the sticky player controls cover the bottom of the coverage note in the captured viewport. The note fits above the controls in the Peak Volume screenshot. | Check whether users can scroll the entire Cover note into view and read it at phone-sized viewports. |

## Separate public card check

The public card returned **3,224 public commit matches** and **459 public PRs opened** when checked on 2026-12-04 UTC. The public search match count and the recap’s deduplicated commit count measure different things. Card data can also be cached. Treat the card as an independent comparison point, particularly for the blank PR display. [Public 2026 card](https://pushprint.flyboybyte.com/card/flyboy-byte.svg?year=2026)

## Reproduction notes

- Open the hosted 2026 public mix on a phone in a signed-in session. Record the Cover and Peak Volume values and which fields show zero, a dash, or a coverage note.
- Repeat while signed out. Record the effective data source, year, access scope, and approximate observation time for each surface before comparing figures.
- Use public or synthetic examples to reconcile mismatches. Keep credentials, private repository details, and raw authenticated responses out of the log.
