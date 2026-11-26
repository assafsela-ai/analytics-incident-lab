# Data Agent Evals

Use the same CSV tasks and checks to compare Codex and Claude Code with the skills enabled and with no project skills installed. The grader compares JSON values. It requires no model call or API key.

## Run the offline reference

```sh
npm run eval
```

The reference measures the repository's calculation code against fixed expected results. It does not measure either agent. The four cases cover broken tracking, a real traffic drop, ambiguous campaign IDs, and an incomplete KPI export.

## Compare agent runs

From the repository root, create a new run directory for each client and condition.

```sh
node data-agent-evals/run.cjs prepare ../analytics-lab-eval-runs/codex-skill --with-skills codex
node data-agent-evals/run.cjs prepare ../analytics-lab-eval-runs/codex-base
node data-agent-evals/run.cjs prepare ../analytics-lab-eval-runs/claude-skill --with-skills claude
node data-agent-evals/run.cjs prepare ../analytics-lab-eval-runs/claude-base
```

Each run directory contains four case folders. For each case, start a fresh agent session **inside the case folder**, read `PROMPT.md`, and save the agent's final JSON as `result.json` in that folder. Place the run directory outside other projects and disable any user-level or plugin copies of these skills during a baseline run. Use the same model and settings for both runs of each client.

For a skill-enabled run, ask the agent to use the KPI skill when there is a daily KPI CSV and the attribution skill when there are link and session CSVs. Cases with all three inputs can use both. You can also use the client's normal skill discovery and note whether it selected the skill.

To run a case with a signed-in CLI, enter the case directory first.

```sh
codex exec --skip-git-repo-check -o result.json "Read PROMPT.md and follow it. Return the final JSON."
claude -p "Read PROMPT.md and follow it. Return the final JSON." > result.json
```

Run the grader from the repository root for each group of answers.

```sh
node data-agent-evals/run.cjs score ../analytics-lab-eval-runs/codex-skill
node data-agent-evals/run.cjs score ../analytics-lab-eval-runs/claude-skill
```

The score lists passing checks by case and shows expected and actual values for failures. Missing, invalid, and incomplete answers fail the checks they cannot satisfy. Use `node data-agent-evals/run.cjs list` to list the cases or `node data-agent-evals/run.cjs prompt CASE` to print one case prompt. Add new cases in [cases.json](cases.json) with fixture files, a task, and literal expected values.
