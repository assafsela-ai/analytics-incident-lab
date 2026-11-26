---
name: audit-campaign-attribution
description: Reconcile campaign link records from a CRM or email platform with GA4 landing sessions. Use when links may have lost a campaign ID, traffic has unknown attribution, or campaign totals need an auditable count of confirmed matches and gaps.
---

# Audit campaign attribution

The included local CSV helper uses Node.js 20 or later.

1. Confirm the exact query parameter, date range, campaign and landing-page scope. Export one row per distinct link/version and one row per distinct analytics session. Keep sends, opens, clicks and visits separate. Use [the input formats](references/input-formats.md) to normalize GA4 and CRM exports and keep source fields traceable.
2. Run the local helper using its path from the installed skill directory. Use `--parameter` when the campaign uses a key other than `cid`.

   ```sh
   node <skill-dir>/scripts/analyze.cjs attribution --links <links.csv> --visits <sessions.csv>
   ```

3. Compare the expected ID with each actual destination. Match a session on the full, decoded, case-sensitive query value to exactly one expected ID. Review missing, unmatched, ambiguous, repeated, and invalid cases separately. Keep those sessions in unknown attribution. A singular match identifies a link record. It does not establish who visited or prove a person used a given browser.
4. Compare links and tracking behavior around the timeline. A missing ID on a changed link is observable evidence. Assigning an individual session to that link requires independent evidence with a valid join key. Treat opens and platform-reported clicks as separate event counts if the inputs include them.

Report total in-scope sessions, confirmed and unknown counts, unknown breakdown, and concrete affected link IDs. Cite the input files and date range. Explain what a test click or redirect trace would confirm. Include raw URLs or identifying rows only when needed for the task.
