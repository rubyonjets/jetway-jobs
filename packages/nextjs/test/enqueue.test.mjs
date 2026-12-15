import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import test from "node:test";
import { enqueue } from "../src/enqueue.mjs";

test("enqueue sends the Rails-compatible envelope to the selected SQS queue", async (t) => {
  const messages = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const message = JSON.parse(Buffer.concat(chunks).toString());
    messages.push(message);
    response.setHeader("Content-Type", "application/x-amz-json-1.0");
    const MD5OfMessageBody = createHash("md5").update(message.MessageBody).digest("hex");
    response.end(JSON.stringify({ MessageId: "sqs-fixture", MD5OfMessageBody }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());

  const endpoint = `http://127.0.0.1:${server.address().port}`;
  const variables = {
    AWS_ACCESS_KEY_ID: "fixture",
    AWS_SECRET_ACCESS_KEY: "fixture",
    AWS_REGION: "us-west-2",
    AWS_ENDPOINT_URL_SQS: endpoint,
    JETWAY_WORKER_QUEUE_URLS: JSON.stringify({
      default: `${endpoint}/123456789012/default`,
      urgent: `${endpoint}/123456789012/urgent`,
    }),
  };
  for (const [key, value] of Object.entries(variables)) {
    const previous = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
  }
  const id = await enqueue("demo_tick", ["hello"], { queue: "urgent" });
  assert.equal(messages.length, 1);
  assert.match(messages[0].QueueUrl, /\/urgent$/);
  assert.deepEqual(JSON.parse(messages[0].MessageBody), {
    job_class: "DemoTickJob",
    job_id: id,
    arguments: ["hello"],
  });
  await assert.rejects(() => enqueue("demo_tick", [], { queue: "missing" }), /no SQS URL/);
});
