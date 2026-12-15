import { randomUUID } from "node:crypto";
import { SendMessageCommand, SQSClient } from "@aws-sdk/client-sqs";
import { jobClassName } from "./job-name.mjs";

let client;

export async function enqueue(name, args = [], { queue = "default" } = {}) {
  const jobClass = jobClassName(name);
  if (!Array.isArray(args)) throw new TypeError("Pass job arguments as an array");

  const queueUrl = resolveQueue(queue);
  const jobId = randomUUID();
  const body = JSON.stringify({ job_class: jobClass, job_id: jobId, arguments: args });
  client ??= new SQSClient();
  await client.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: body }));
  return jobId;
}

function resolveQueue(queue) {
  const configured = process.env.JETWAY_WORKER_QUEUE_URLS;
  if (configured) {
    const urls = JSON.parse(configured);
    if (urls && Object.hasOwn(urls, queue) && typeof urls[queue] === "string" && urls[queue]) {
      return urls[queue];
    }
  } else if (queue === "default" && process.env.JETWAY_WORKER_QUEUE_URL) {
    return process.env.JETWAY_WORKER_QUEUE_URL;
  }

  throw new Error(`Jetway Jobs has no SQS URL for queue ${JSON.stringify(queue)}. Check the Jetway worker configuration.`);
}
