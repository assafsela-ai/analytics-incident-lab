# Analytics Incident Lab

An email campaign reports **37.6% fewer visits**. Follow the numbers to the landing page, inspect the exact links, and decide whether traffic fell or tracking failed.

## Try the lab

**[Open the live demo](https://assafsela-ai.github.io/analytics-incident-lab/)**. It uses fictional data and needs no account or API key.

[![Open the live demo. Attributed visits fell 37.6% while landing page visits and orders held steady.](assets/analytics-incident-comparison.webp)](https://assafsela-ai.github.io/analytics-incident-lab/)

To run it offline, download or clone the repository and open [docs/index.html](docs/index.html) in a browser. The demo needs no package install or backend.

1. Start with **Fieldnote launch**. Inspect the day of the template update, then compare GA4 visits with landing-page visits and orders.
2. Open **Inspect links**, filter by **Needs review**, and select the updated hero. Replay the saved URL in the browser to see what the session would record.
3. Download the findings or switch to **Grove launch**. It opens with the same campaign chart and different underlying evidence.

**Case files** downloads the CSVs for the selected case. The web app and the skill helpers use the same calculation code. For a local HTTP preview, run `npm start` with Node.js 20 or later and open [localhost:4176](http://127.0.0.1:4176/).

## Install the skills

Run this from the repository with Node.js 20 or later.

```sh
node tools/install-skills.cjs
```

Open a Codex or Claude Code session at the repository root. The installer copies each skill and its local helper into `.agents/skills/` for Codex and `.claude/skills/` for Claude Code. To install in another project, add `--project "/path/to/project"`. Use `--target codex` or `--target claude` to install for one client. The installer preserves existing skills. To update a previously installed copy, first move that copy out of the client's skills folder.

| Skill | Codex | Claude Code |
| --- | --- | --- |
| [Investigate a KPI drop](skills/investigate-kpi-drop/SKILL.md) | `$investigate-kpi-drop` | `/investigate-kpi-drop` |
| [Audit campaign attribution](skills/audit-campaign-attribution/SKILL.md) | `$audit-campaign-attribution` | `/audit-campaign-attribution` |

For a first run, ask the KPI skill to investigate `docs/data/fieldnote/daily-kpis.csv` using April 13–19, 2026 as the baseline and April 20–26, 2026 as the current period. Ask the attribution skill to reconcile `docs/data/fieldnote/crm-links.csv` with `docs/data/fieldnote/ga4-sessions.csv`. To use your own files, follow the [KPI format](skills/investigate-kpi-drop/references/input-formats.md) or the [link and session formats](skills/audit-campaign-attribution/references/input-formats.md).

The helper also runs directly without an agent.

```sh
node tools/analyze.cjs kpi --daily docs/data/fieldnote/daily-kpis.csv --before 2026-04-13:2026-04-19 --after 2026-04-20:2026-04-26
node tools/analyze.cjs attribution --links docs/data/fieldnote/crm-links.csv --visits docs/data/fieldnote/ga4-sessions.csv
```

The browser and CLI helpers process data locally. When you give files to an agent, use data you are allowed to share with that provider.

[Agent Skills specification](https://agentskills.io/specification) · [Codex documentation](https://developers.openai.com/codex/skills/) · [Claude Code documentation](https://code.claude.com/docs/en/skills)

## Run the checks

```sh
npm test
npm run eval
```

The [data-agent-evals kit](data-agent-evals/README.md) also prepares isolated workspaces and scores real Codex or Claude Code answers with the same checks. Use `npm run generate` to rebuild the sample CSVs and the data embedded in the demo.

Released under the [MIT License](LICENSE).
