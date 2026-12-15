# Jetway Jobs for Next.js

Add a job under `app/jobs` and Jetway Jobs discovers it when Next.js starts
development or builds your app. To run it on a schedule, add a matching entry
to `jetway.yml`.

This preview supports Next.js 16 App Router apps with the standard
`/jetway/jobs` worker path. The examples use Node.js 24.

## Install the preview

Clone this repository alongside your app and pack the npm package. Run these
commands from your Next.js app. Keep the tarball in `vendor/` alongside
`package-lock.json` so Jetway and CI can install the same package.

    mkdir -p vendor
    npm pack ../jetway-jobs/packages/nextjs --pack-destination vendor
    npm install ./vendor/jetway-jobs-0.1.0.tgz

If you’re following along with the
[Next.js worker demo](https://github.com/rubyonjets/jetway-demos/tree/main/nextjs-worker),
use a copy and remove its handwritten `app/jetway/jobs/route.js` before
adding the package. Replace the demo's `demo_tick` schedule with the
`demo` schedule below.

Wrap the app’s settings in `next.config.mjs`.

```js
import { withJetwayJobs } from "jetway-jobs/next";

export default withJetwayJobs({});
```

Jetway Jobs writes `app/jetway/jobs/route.js` with static imports so the
Next.js build can bundle each job. Add the generated route to `.gitignore`.
Apps using `src/app` use the same paths relative to that directory. Restart
`next dev` after adding, renaming, or removing a job file so the imports update.

## Write a job

Save this class in `app/jobs/demo.js`. The filename establishes the job name
`demo`. The class’s `perform` method receives the arguments supplied by the
sender.

```js
export default class DemoJob {
  async perform(message) {
    console.log("Demo job ran", message);
  }
}
```

Use a flat directory of `.js`, `.mjs`, or `.ts` job files. Choose lowercase
filenames such as `demo.js` or `send_report.ts`. Jetway Jobs derives a stable
SQS payload name from the filename. A job that needs the message ID can accept
`{ jobId }` in its constructor.

## Run a scheduled job

Enable the worker and give the schedule the same name as the job file.
Keep existing worker settings when you add this to `jetway.yml`.

```yaml
worker:
  enabled: true

schedules:
  demo:
    expression: "rate(1 minute)"
```

Run `jetway deploy`. The scheduled invocation passes the intended run time to
`DemoJob`'s `perform` method as an ISO 8601 string. Follow the default worker
to see it run.

    jetway logs --function worker:default --follow

## Enqueue the same job from Node.js

Replace the demo’s `enqueue.mjs`, or add this sender to your app.

```js
import { enqueue } from "jetway-jobs";

const jobId = await enqueue("demo", ["Hello from SQS"]);
console.log(jobId);
```

For a terminal sender, export `JETWAY_WORKER_QUEUE_URL` using the
`WorkerQueueUrl` stack output, then run `node enqueue.mjs` with your AWS
profile and region. Jetway supplies the URL to the deployed app. To send to a
named queue, pass `{ queue: "urgent" }` as the third argument and use
`JETWAY_WORKER_QUEUE_URLS` from the `WorkerQueueUrls` output.

## Try the route locally

Start Next.js in worker mode on the loopback interface.

    JETWAY_WORKER=true npm run dev -- --hostname 127.0.0.1

From another terminal, POST a sample SQS event. An HTTP `204` means the job
finished. Look for the message in the dev server’s terminal.

```sh
curl -i http://127.0.0.1:3000/jetway/jobs \
  -H 'content-type: application/json' \
  -d '{"Records":[{"eventSource":"aws:sqs","body":"{\"job_class\":\"DemoJob\",\"job_id\":\"local-test\",\"arguments\":[\"Hello locally\"]}"}]}'
```

Jetway supplies worker mode on the private Lambda. The regular web process
returns `404` for the worker route. The handler validates a batch before
running it and lets job errors fail the invocation so SQS can retry the batch.
Make repeated executions safe for jobs that send email or modify data.

## Package checks

    npm ci
    npm test
    npm pack --dry-run
