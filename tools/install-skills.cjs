const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const args = process.argv.slice(2);
const targets = { codex: ".agents", claude: ".claude" };
const names = ["investigate-kpi-drop", "audit-campaign-attribution"];
const usage = "node tools/install-skills.cjs [--target codex|claude|both] [--project DIRECTORY]";

function install() {
  if (args.includes("--help")) return console.log(usage);
  let target = "both";
  let project = root;
  const seen = new Set();
  for (let i = 0; i < args.length; i += 2) {
    const [option, value] = args.slice(i, i + 2);
    if (seen.has(option) || !value || value.startsWith("--")) throw new Error(usage);
    if (option === "--target" && ["codex", "claude", "both"].includes(value)) target = value;
    else if (option === "--project") project = path.resolve(value);
    else throw new Error(usage);
    seen.add(option);
  }
  if (!fs.statSync(project).isDirectory()) throw new Error("Project must be an existing directory.");

  const locations = target === "both" ? Object.values(targets) : [targets[target]];
  const plan = locations.flatMap((location) => names.map((name) => ({
    folder: path.join(project, location, "skills", name),
    files: {
      "SKILL.md": path.join(root, "skills", name, "SKILL.md"),
      "references/input-formats.md": path.join(root, "skills", name, "references", "input-formats.md"),
      "scripts/analyze.cjs": path.join(root, "tools", "analyze.cjs"),
      "scripts/engine.cjs": path.join(root, "docs", "engine.js")
    }
  })));
  for (const { folder, files } of plan) {
    for (const dir of [folder, path.dirname(folder), path.dirname(path.dirname(folder))]) {
      const stat = fs.lstatSync(dir, { throwIfNoEntry: false });
      if (stat && !stat.isDirectory()) throw new Error(`Installation path must be a regular directory: ${dir}`);
    }
    if (fs.existsSync(folder)) {
      // An exact rerun is safe. Preserve any custom or already-installed skill.
      for (const [dest, source] of Object.entries(files)) {
        const existing = path.join(folder, dest);
        const stat = fs.lstatSync(existing, { throwIfNoEntry: false });
        const parent = fs.lstatSync(path.dirname(existing), { throwIfNoEntry: false });
        if (!parent?.isDirectory() || !stat?.isFile() ||
          !fs.readFileSync(existing).equals(fs.readFileSync(source))) {
          throw new Error(`Skill already exists with different contents: ${folder}`);
        }
      }
    }
  }
  for (const { folder, files } of plan) {
    if (fs.existsSync(folder)) {
      console.log(`Already installed ${folder}`);
      continue;
    }
    fs.mkdirSync(path.dirname(folder), { recursive: true });
    const staging = fs.mkdtempSync(path.join(path.dirname(folder), ".incident-install-"));
    try {
      for (const [name, source] of Object.entries(files)) {
        const destination = path.join(staging, name);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(source, destination);
      }
      fs.renameSync(staging, folder);
    } catch (error) {
      fs.rmSync(staging, { recursive: true, force: true });
      throw error;
    }
    console.log(`Installed ${folder}`);
  }
}

try {
  install();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
