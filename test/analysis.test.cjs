const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { investigate, audit, parseCsv } = require("../docs/engine.js");
const { grade, reference } = require("../data-agent-evals/run.cjs");
const evalCases = require("../data-agent-evals/cases.json");
const root = path.resolve(__dirname, "..");
const read = (...parts) => fs.readFileSync(path.join(root, ...parts), "utf8");

test("the browser embeds the exact CSV fixtures and starts both cases with the same KPI", () => {
  const browser = vm.createContext({});
  vm.runInContext(read("docs", "case-data.js"), browser);
  const cases = Array.from(browser.IncidentCases);
  const results = cases.map((item) => {
    for (const [file, csv] of Object.entries(item.files)) {
      assert.equal(csv, read("docs", "data", item.slug, file));
    }
    return investigate(item.files["daily-kpis.csv"], item.baselineRange, item.currentRange);
  });
  assert.deepEqual(results[0].daily.map((row) => row.attributed_visits),
    results[1].daily.map((row) => row.attributed_visits));
  assert.notEqual(results[0].totals.after.landing_visits, results[1].totals.after.landing_visits);
});

test("CSV supports UTF-8 BOM, quoted commas, escaped quotes, and newlines", () => {
  const rows = parseCsv('\uFEFFid,note\r\n1,"A, ""quoted""\nline"\r\n', ["id", "note"]);
  assert.deepEqual(rows, [{ id: "1", note: 'A, "quoted"\nline' }]);
  assert.throws(() => parseCsv('id,note\n1,"bad"x', ["id"]), /quoting/);
  assert.throws(() => parseCsv("id,note\n1", ["id"]), /field count/);
  assert.throws(() => parseCsv("id,id\n1,2", ["id"]), /distinct/);
});

test("KPI checks ranges, missing rows, zero baselines, and duplicate grains", () => {
  const csv = read("data-agent-evals", "fixtures", "incomplete-kpi", "daily-kpis.csv");
  const result = investigate(csv, "2026-04-13:2026-04-15", "2026-04-20:2026-04-22");
  assert.equal(result.comparable, false);
  assert.deepEqual(result.issues, [
    "The after period has missing dates.",
    "The after period has missing date/segment rows."
  ]);
  assert.equal(result.delta.attributed_visits.percent, null);
  assert.throws(() => investigate(csv, "2026-04-30:2026-04-31", "2026-05-01:2026-05-02"), /Invalid range/);
  assert.throws(() => investigate(csv, "2026-04-13:2026-04-20", "2026-04-20:2026-04-22"), /before/);
  assert.throws(() => investigate(csv + "2026-04-13,Mobile,0,12,1\n",
    "2026-04-13:2026-04-15", "2026-04-20:2026-04-22"), /Duplicate KPI record/);
});

test("attribution matches exact decoded IDs and leaves all other sessions unassigned", () => {
  const links = read("data-agent-evals", "fixtures", "ambiguous-attribution", "crm-links.csv");
  const visits = read("data-agent-evals", "fixtures", "ambiguous-attribution", "ga4-sessions.csv");
  const result = audit(links, visits);
  assert.deepEqual(result.visits.map(({ linkId }) => linkId), ["hero", null, null, null, null, null, "plus", null]);
  assert.equal(result.totals.unknown, 6);
  assert.throws(() => audit(links, visits + "2026-04-22,S-001,https://example.test/spring\n"), /session_id/);
  const alternate = audit(links.replaceAll("?cid=", "?utm_id="), visits.replaceAll("cid=", "utm_id="), "utm_id");
  assert.deepEqual(alternate.totals, result.totals);
});

test("grader rejects unsupported answers and accepts numeric tolerance", () => {
  for (const item of evalCases) assert(grade(item, reference(item)).every(({ ok }) => ok));
  const first = reference(evalCases[0]);
  first.kpi.delta.attributed_visits.percent = -37.6;
  first.audit.totals.unknown = 0;
  const wrong = grade(evalCases[0], first).filter(({ ok }) => !ok);
  assert.deepEqual(wrong.map(({ field }) => field), ["audit.totals.unknown"]);
});

test("both packages install cleanly and run inside a project using ES modules", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "analytics-lab-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const run = (args) => execFileSync(process.execPath, args, { cwd: temp, encoding: "utf8", stdio: "pipe" });
  fs.writeFileSync(path.join(temp, "package.json"), '{"type":"module"}');
  const install = [path.join(root, "tools/install-skills.cjs"), "--project", temp];
  run(install);
  assert.match(run(install), /Already installed/);
  for (const platform of [".agents", ".claude"]) {
    const skillRoot = path.join(temp, platform, "skills");
    const runner = (skill) => path.join(skillRoot, skill, "scripts", "analyze.cjs");
    const input = (file) => path.join(root, "docs", "data", "fieldnote", file);
    const result = JSON.parse(run([runner("investigate-kpi-drop"), "kpi", "--daily", input("daily-kpis.csv"),
      "--before", "2026-04-13:2026-04-19", "--after", "2026-04-20:2026-04-26"]));
    assert.equal(result.totals.after.attributed_visits, 106);
    const report = JSON.parse(run([runner("audit-campaign-attribution"), "attribution", "--links", input("crm-links.csv"),
      "--visits", input("ga4-sessions.csv")]));
    assert.equal(report.totals.unknown, 64);
  }
  const touched = path.join(temp, ".agents/skills/investigate-kpi-drop/SKILL.md");
  fs.appendFileSync(touched, "\ncustom text\n");
  assert.throws(() => run(install), /different contents/);
  assert.match(fs.readFileSync(touched, "utf8"), /custom text/);
});

test("the eval CLI prepares isolated runs and scores saved answers", (t) => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), "analytics-evals-"));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const runner = path.join(root, "data-agent-evals/run.cjs");
  const run = (...args) => execFileSync(process.execPath, [runner, ...args], { encoding: "utf8", stdio: "pipe" });
  const baseline = path.join(temp, "baseline");
  const enabled = path.join(temp, "with-skills");
  run("prepare", baseline);
  run("prepare", enabled, "--with-skills", "codex");
  for (const item of evalCases) {
    const empty = path.join(baseline, item.id);
    assert(fs.existsSync(path.join(empty, "PROMPT.md")));
    assert(!fs.existsSync(path.join(empty, ".agents")));
    assert(!fs.existsSync(path.join(empty, "cases.json")));
    assert(fs.existsSync(path.join(enabled, item.id, ".agents/skills")));
    assert(!fs.existsSync(path.join(enabled, item.id, ".claude")));
    const answer = JSON.stringify(reference(item));
    fs.writeFileSync(path.join(empty, "result.json"), "\uFEFF```json\n" + answer + "\n```", "utf16le");
  }
  assert.match(run("score", baseline), /Total: 31\/31/);
  fs.writeFileSync(path.join(baseline, evalCases[0].id, "result.json"), "{}");
  assert.throws(() => run("score", baseline), (error) => error.status === 1 && /Total: 20\/31/.test(error.stdout));
});
