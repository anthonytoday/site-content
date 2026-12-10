// scripts/write-build-info.mjs: writes the Workers Builds commit SHA, and "unknown" for a missing or bad value.
// Run: node test/build-info.test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const script = new URL("../scripts/write-build-info.mjs", import.meta.url).pathname;
const dir = mkdtempSync(join(tmpdir(), "build-info-"));
let failed = 0;
const run = (name, env, expected) => {
  const out = join(dir, "bi.js");
  const e = { ...process.env }; delete e.WORKERS_CI_COMMIT_SHA; Object.assign(e, env);
  execFileSync(process.execPath, [script, out], { env: e, stdio: "pipe" });
  try { assert.match(readFileSync(out, "utf8"), new RegExp('export const BUILD_SHA = "' + expected + '";')); console.log("PASS " + name); }
  catch (err) { failed++; console.log("FAIL " + name + ": " + err.message); }
};
run("full SHA is written", { WORKERS_CI_COMMIT_SHA: "63e79df0123456789abcdef0123456789abcdef0" }, "63e79df0123456789abcdef0123456789abcdef0");
run("missing variable writes unknown", {}, "unknown");
run("non-hex value writes unknown", { WORKERS_CI_COMMIT_SHA: "\";alert(1)//" }, "unknown");
rmSync(dir, { recursive: true, force: true });
if (failed) { console.log(failed + " failed"); process.exit(1); }
console.log("all tests passed");
