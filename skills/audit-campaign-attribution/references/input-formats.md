# Link and session inputs

Use UTF-8 CSV with headers. Other columns are allowed. Keep the original exports and record the filters and field mappings used to prepare the files.

```csv
link_id,label,expected_cid,destination_url
hero-refresh,Updated email hero,spring-hero-v2,https://fieldnote.example/spring?utm_campaign=spring_launch
```

```csv
date,session_id,landing_url
2026-04-22,S-001,https://fieldnote.example/spring?utm_campaign=spring_launch
```

- Use one record per link/version. `label` is optional. `expected_cid` is the decoded ID from the campaign registry. Keep the actual URL separate so the tool can detect a missing or different value. The default query parameter is `cid`.
- Filter the sessions to the intended scope and dates before the audit. Use the first usable landing URL for each distinct session. If the export contains event rows, build a stable session key using fields in the source and deduplicate by that key.
- URL parsing decodes each query value once. Keep IDs case-sensitive. Multiple occurrences of the parameter are flagged. Shared expected IDs are ambiguous. A matched ID identifies a link record.
- When visits from other channels might reach the same page, describe the session count as candidate visits. A missing ID does not establish the session source.
