import assert from "node:assert/strict";
import test from "node:test";
import { createHandler } from "../src/worker.mjs";

function request(...payloads) {
  return new Request("http://localhost/jetway/jobs", {
    method: "POST",
    body: JSON.stringify({
      Records: payloads.map((payload) => ({ eventSource: "aws:sqs", body: JSON.stringify(payload) })),
    }),
  });
}

const queued = { job_class: "DemoTickJob", job_id: "job-1", arguments: ["hello"] };
const scheduled = {
  type: "jetway.schedule.v1",
  name: "demo_tick",
  scheduled_at: "2026-12-15T10:00:00Z",
};

test("the public web process rejects worker requests", async (t) => {
  t.mock.method(console, "error", () => assert.fail("Should not inspect the request"));
  const previous = process.env.JETWAY_WORKER;
  delete process.env.JETWAY_WORKER;
  t.after(() => {
    if (previous !== undefined) process.env.JETWAY_WORKER = previous;
  });
  const response = await createHandler([])(request(queued));
  assert.equal(response.status, 404);
});

test("a worker resolves queued and scheduled jobs and validates a full batch first", async (t) => {
  const previous = process.env.JETWAY_WORKER;
  process.env.JETWAY_WORKER = "true";
  t.after(() => {
    if (previous === undefined) delete process.env.JETWAY_WORKER;
    else process.env.JETWAY_WORKER = previous;
  });
  const executions = [];
  class DemoTickJob {
    constructor(context) { this.context = context; }
    async perform(value) { executions.push([this.context, value]); }
  }
  const handle = createHandler([["demo_tick", DemoTickJob]]);
  const errors = t.mock.method(console, "error", () => {});

  assert.equal((await handle(request(queued, { ...scheduled, name: "missing" }))).status, 422);
  assert.deepEqual(executions, []);
  assert.match(errors.mock.calls[0].arguments[0], /missing/);
  assert.equal((await handle(request(queued, scheduled))).status, 204);
  assert.deepEqual(executions, [
    [{ jobId: "job-1" }, "hello"],
    [{ schedule: "demo_tick" }, scheduled.scheduled_at],
  ]);
});

test("a failed job propagates its error so Lambda can retry the SQS batch", async (t) => {
  const previous = process.env.JETWAY_WORKER;
  process.env.JETWAY_WORKER = "true";
  t.after(() => {
    if (previous === undefined) delete process.env.JETWAY_WORKER;
    else process.env.JETWAY_WORKER = previous;
  });
  class DemoTickJob {
    perform() { throw new Error("database unavailable"); }
  }
  const handle = createHandler([["demo_tick", DemoTickJob]]);
  await assert.rejects(() => handle(request(queued)), /database unavailable/);
});
