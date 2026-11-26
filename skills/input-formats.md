# Input formats

The local helper reads UTF-8 CSV with headers. Other columns are allowed. Normalize field names from your own exports before running it. Keep an untouched copy of the original source files and record any filters or changes used to create the normalized files.

## KPI file

```csv
date,segment,attributed_visits,landing_visits,orders
2026-04-13,Mobile,15,15,2
2026-04-13,Desktop,9,9,1
```

- `date` uses `YYYY-MM-DD`. Compare inclusive ranges. Use a consistent time zone across sources.
- `segment` is one mutually exclusive, consistently defined group. Use `All` when only overall totals are available. Exclude precomputed total rows when segment rows are present.
- All three count fields must be nonnegative whole numbers. Include legitimate zero rows. Leave missing dates or segment rows missing so the report can flag the coverage gap. If a metric is unavailable, tell the user which comparison is blocked. Never replace missing counts with zero.
- The helper totals counts and reports absolute and relative changes. It does not calculate a conversion rate automatically, since its denominator depends on the KPI definition.

## Link and session files

```csv
link_id,label,expected_cid,destination_url
hero-refresh,Updated email hero,spring-hero-v2,https://fieldnote.example/spring?utm_campaign=spring_launch
```

```csv
date,session_id,landing_url
2026-04-22,S-001,https://fieldnote.example/spring?utm_campaign=spring_launch
```

- Use one record per link/version. `label` is optional. `expected_cid` is the decoded ID from the campaign registry. Keep the actual URL separate so the tool can detect a missing or different value. The default query parameter is `cid`.
- Filter the sessions to the intended scope and dates before running the audit. Use the first usable landing URL for each distinct session. If the analytics export contains only event rows, build a stable session key using the fields available in the source and deduplicate by that key.
- URL parsing decodes each query value once. Keep IDs case-sensitive. Multiple occurrences of the parameter are flagged. Shared expected IDs are ambiguous. A matched ID identifies a link record.
- When visits from other channels might reach the same page, describe the session count as candidate visits. A missing ID does not establish the session source.
