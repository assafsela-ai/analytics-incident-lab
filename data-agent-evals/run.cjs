const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const { investigate, audit } = require("../docs/engine.js");
const cases = require("./cases.json");

function reference(item) {
  const read = (file) => fs.readFileSync(path.join(__dirname, item.folder, file), "utf8");
  const result = {};
  if (item.before) result.kpi = investigate(read("daily-kpis.csv"), item.before, item.after);
  if (item.audit) result.audit = audit(read("crm-links.csv"), read("ga4-sessions.csv"));
  if (!result.kpi) return result;
  const { comparable, delta } = result.kpi;
  result.outcome = "insufficient_data";
  if (comparable && delta.landing_visits.absolute < 0 && delta.orders.absolute < 0) {
    result.outcome = "real_decline";
  } else if (comparable && delta.attributed_visits.absolute < 0 && delta.landing_visits.absolute === 0 &&
    delta.orders.absolute === 0 && result.audit?.links.some(({ status }) => status === "missing_id") &&
    result.audit.totals.missing_id > 0) {
    result.outcome = "measurement_issue";
  }
  return result;
}

function prompt(item) {
  const periods = item.before ? `Baseline: ${item.before}. Current: ${item.after}. Dates are inclusive.\n` : "";
  return `# ${item.id}\n\n${item.task}\n\n${periods}` +
    "Use the CSV files in this folder. The date formats are ISO. Treat fixtures as the full evidence available.\n\n" +
    "Return one JSON object as your final response. Use the following paths and JSON types. " +
    "These are dot-separated paths inside nested objects or arrays. Array indices start at 0. " +
    "Use source CSV row order for links and visits, and rank segments by largest drop first. " +
    "You may include additional fields and supporting notes.\n\n" +
    item.checks.map(({ path: field, equals }) => `- \`${field}\` (${equals === null ? "number, string, or null as appropriate" : typeof equals})`).join("\n") + "\n";
}

function get(result, field) {
  return field.split(".").reduce((subtree, key) =>
    subtree !== null && typeof subtree === "object" && Object.hasOwn(subtree, key) ? subtree[key] : undefined, result);
}

function grade(item, result) {
  return item.checks.map(({ path: field, equals, tolerance }) => {
    const actual = get(result, field);
    const ok = tolerance === undefined ? actual === equals :
      typeof actual === "number" && Number.isFinite(actual) && Math.abs(actual - equals) <= tolerance;
    return { field, ok, actual, equals };
  });
}

function prepare(directory, target) {
  if (!directory || fs.existsSync(directory)) throw new Error("Provide a new directory for the eval workspaces.");
  if (target && !["codex", "claude"].includes(target)) throw new Error("Use --with-skills codex or --with-skills claude.");
  fs.mkdirSync(directory, { recursive: true });
  for (const item of cases) {
    const workspace = path.resolve(directory, item.id);
    fs.cpSync(path.join(__dirname, item.folder), workspace, { recursive: true });
    fs.writeFileSync(path.join(workspace, "PROMPT.md"), prompt(item));
    if (target) {
      execFileSync(process.execPath, [
        path.join(__dirname, "../tools/install-skills.cjs"), "--target", target, "--project", workspace
      ], { stdio: "ignore" });
    }
  }
  console.log(`Prepared ${cases.length} workspaces at ${path.resolve(directory)}.`);
}

function readResult(directory, item) {
  const file = path.join(directory, item.id, "result.json");
  try {
    const bytes = fs.readFileSync(file);
    const encoding = bytes[0] === 0xFF && bytes[1] === 0xFE ? "utf16le" : "utf8";
    const text = bytes.toString(encoding).replace(/^\uFEFF/, "").trim();
    const fenced = text.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
    return JSON.parse(fenced?.[1] ?? text);
  } catch (error) {
    console.error(`${item.id}: ${error.message}`);
    return {};
  }
}

function score(getResult) {
  let passing = 0;
  let total = 0;
  for (const item of cases) {
    const checks = grade(item, getResult(item));
    const correct = checks.filter(({ ok }) => ok).length;
    console.log(`${item.id}: ${correct}/${checks.length}`);
    for (const { field, ok, actual, equals } of checks) {
      if (!ok) console.log(`  ${field}: expected ${JSON.stringify(equals)}, got ${JSON.stringify(actual) ?? "missing"}`);
    }
    passing += correct;
    total += checks.length;
  }
  console.log(`Total: ${passing}/${total} checks passed.`);
  if (passing !== total) process.exitCode = 1;
}

if (require.main === module) {
  const [command, value, option, target, extra] = process.argv.slice(2);
  try {
    if (command === "reference" && !value) score(reference);
    else if (command === "list" && !value) cases.forEach(({ id }) => console.log(id));
    else if (command === "prompt" && value && !option) {
      const item = cases.find(({ id }) => id === value);
      if (!item) throw new Error(`Unknown case: ${value}`);
      console.log(prompt(item));
    } else if (command === "prepare" && value && !extra && (!option || (option === "--with-skills" && target))) {
      prepare(value, target);
    } else if (command === "score" && value && !option) {
      score((item) => readResult(value, item));
    } else {
      throw new Error("Usage: node data-agent-evals/run.cjs reference | list | prompt CASE | prepare DIR [--with-skills codex|claude] | score DIR");
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { grade, prompt, reference };
