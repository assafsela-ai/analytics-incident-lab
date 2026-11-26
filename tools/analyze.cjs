const { existsSync, readFileSync } = require("node:fs");
const { join } = require("node:path");

const installedEngine = join(__dirname, "engine.cjs");
const engine = require(existsSync(installedEngine) ? installedEngine : "../docs/engine.js");
const usage = [
  "node analyze.cjs kpi --daily FILE --before YYYY-MM-DD:YYYY-MM-DD --after YYYY-MM-DD:YYYY-MM-DD",
  "node analyze.cjs attribution --links FILE --visits FILE [--parameter cid]"
].join("\n");

function parseOptions(args, required, optional = []) {
  const result = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i];
    const value = args[i + 1];
    if (![...required, ...optional].includes(key) || !value || value.startsWith("--") || Object.hasOwn(result, key)) {
      throw new Error(`Unexpected or incomplete option: ${key}.`);
    }
    result[key] = value;
  }
  for (const key of required) {
    if (!Object.hasOwn(result, key)) throw new Error(`Missing option: ${key}.`);
  }
  return result;
}

function main([mode, ...args]) {
  if (mode === "kpi") {
    const options = parseOptions(args, ["--daily", "--before", "--after"]);
    return engine.investigate(readFileSync(options["--daily"], "utf8"), options["--before"], options["--after"]);
  }
  if (mode === "attribution") {
    const options = parseOptions(args, ["--links", "--visits"], ["--parameter"]);
    return engine.audit(readFileSync(options["--links"], "utf8"), readFileSync(options["--visits"], "utf8"), options["--parameter"]);
  }
  if (mode === "--help") return null;
  throw new Error("Choose kpi or attribution.");
}

try {
  const result = main(process.argv.slice(2));
  console.log(result === null ? usage : JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message + "\n" + usage);
  process.exitCode = 1;
}
