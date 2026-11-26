# Daily KPI input

Use UTF-8 CSV with headers and one row per date and segment. Other columns are allowed. Keep the original exports and record the filters and field mappings used to prepare the file.

```csv
date,segment,attributed_visits,landing_visits,orders
2026-04-13,Mobile,15,15,2
2026-04-13,Desktop,9,9,1
```

- `date` uses `YYYY-MM-DD`. Compare inclusive ranges. Use a consistent time zone across sources.
- `segment` is one mutually exclusive, consistently defined group. Use `All` when only overall totals are available. Exclude precomputed total rows when segment rows are present.
- All three count fields must be nonnegative whole numbers. Include legitimate zero rows. Leave missing dates or segment rows missing so the report can flag the coverage gap. If a metric is unavailable, tell the user which comparison is blocked. Never replace missing counts with zero.
- The helper totals counts and reports absolute and relative changes. Calculate conversion rates separately using the agreed denominator.
