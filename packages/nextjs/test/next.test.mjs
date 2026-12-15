import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_BUILD } from "next/constants.js";
import { withJetwayJobs } from "../src/next.mjs";

test("Next config discovers JavaScript and TypeScript jobs and protects handwritten routes", (t) => {
  const directory = mkdtempSync(join(tmpdir(), "jetway-next-test-"));
  const previous = process.cwd();
  process.chdir(directory);
  t.after(() => {
    process.chdir(previous);
    rmSync(directory, { recursive: true, force: true });
  });
  mkdirSync("src/app/jobs", { recursive: true });
  writeFileSync("src/app/jobs/demo_tick.ts", "export default class DemoTickJob {}\n");
  writeFileSync("src/app/jobs/demo.mjs", "export default class DemoJob {}\n");
  writeFileSync("src/app/jobs/types.d.ts", "export {}\n");

  const configure = withJetwayJobs({ reactStrictMode: true });
  assert.deepEqual(configure(PHASE_PRODUCTION_BUILD), { reactStrictMode: true });
  const route = "src/app/jetway/jobs/route.js";
  const generated = readFileSync(route, "utf8");
  assert.match(generated, /import Job0 from "\.\.\/\.\.\/jobs\/demo\.mjs"/);
  assert.match(generated, /import Job1 from "\.\.\/\.\.\/jobs\/demo_tick\.ts"/);
  assert.doesNotMatch(generated, /types\.d\.ts/);

  writeFileSync("src/app/jobs/demo-tick.js", "export default class DuplicateJob {}\n");
  assert.throws(() => configure(PHASE_PRODUCTION_BUILD), /more than one file for DemoTickJob/);
  writeFileSync(route, "export const POST = () => new Response(null);\n");
  assert.throws(() => configure(PHASE_DEVELOPMENT_SERVER), /Move the existing route/);
  assert.match(readFileSync(route, "utf8"), /new Response/);
});
