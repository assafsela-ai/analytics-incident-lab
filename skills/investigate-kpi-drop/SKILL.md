---
name: investigate-kpi-drop
description: Investigate a reported campaign or conversion KPI drop using day-by-segment counts, a matched baseline, and independent evidence from landing visits or orders. Use when a dashboard shows a sudden change and the user wants to tell a real decline from a measurement issue.
---

# Investigate a KPI drop

The included local CSV helper uses Node.js 20 or later.

1. Establish the exact metric, counted unit, scope, time zone, and change window. Look for an equal-length baseline with comparable weekdays, campaign calendar, and source coverage. Ask for missing inputs that could change the conclusion.
2. Use [the input formats](references/input-formats.md) to map one row per date and segment. For conversion rates, confirm the numerator and denominator and recompute from sums. If the KPI is a rate, express the absolute change in percentage points and the relative change separately.
3. Run the helper using its path from the installed skill directory. Quote paths as needed.

   ```sh
   node <skill-dir>/scripts/analyze.cjs kpi --daily <daily.csv> --before <start:end> --after <start:end>
   ```

4. Check `comparable` and `issues` before drawing a conclusion. Missing rows are missing evidence. Use `daily` to locate the break and `segments` to quantify where it occurred. Treat a zero baseline as undefined for relative change.
5. Compare against an independent count over the same scope. Stable landing visits or orders alongside a drop in attributed visits support a measurement hypothesis. Shared collection paths can fail together. If attribution is the suspected cause and comparable link and session exports are available, use the campaign-attribution workflow to test it. A date match or stable aggregate alone cannot prove a cause.

Return the measured change with both periods, the largest segment contribution, supporting counts with their source filenames, the conclusion supported by the evidence, and the next check. Keep any unreconciled gap visible.
