import { jobClassName } from "./job-name.mjs";

export function createHandler(entries) {
  const schedules = new Map(entries);
  const jobs = new Map(entries.map(([name, Job]) => {
    const className = jobClassName(name);
    if (typeof Job?.prototype?.perform !== "function") {
      throw new TypeError(`The ${name} job must default-export a class with a perform method.`);
    }
    return [className, Job];
  }));

  return async function POST(request) {
    if (process.env.JETWAY_WORKER !== "true") return new Response(null, { status: 404 });

    let runs;
    try {
      const { Records } = await request.json();
      if (!Array.isArray(Records) || Records.length === 0) throw new Error("Expected an SQS batch");
      runs = Records.map((record) => prepare(record, jobs, schedules));
    } catch (error) {
      if (error instanceof UnknownJob) console.error(`[Jetway Jobs] ${error.message}`);
      return Response.json({ error: "Expected SQS records for registered Jetway jobs or schedules" }, { status: 422 });
    }

    for (const run of runs) await run();
    return new Response(null, { status: 204 });
  };
}

class UnknownJob extends Error {}

function prepare(record, jobs, schedules) {
  if (record?.eventSource !== "aws:sqs" || typeof record.body !== "string") {
    throw new Error("Expected an SQS record");
  }
  const payload = JSON.parse(record.body);
  if (payload?.type === "jetway.schedule.v1") {
    const { name, scheduled_at: scheduledAt } = payload;
    jobClassName(name);
    if (typeof scheduledAt !== "string" || !/^\d{4}-\d{2}-\d{2}T/.test(scheduledAt) || !Number.isFinite(Date.parse(scheduledAt))) {
      throw new Error("Expected a schedule timestamp");
    }
    const Job = schedules.get(name);
    if (!Job) throw new UnknownJob(`Schedule "${name}" needs a matching file under app/jobs.`);
    return () => new Job({ schedule: name }).perform(scheduledAt);
  }

  const { job_class: name, job_id: jobId, arguments: args } = payload ?? {};
  if (typeof name !== "string" || typeof jobId !== "string" || !jobId || !Array.isArray(args)) {
    throw new Error("Expected a job payload");
  }
  const Job = jobs.get(name);
  if (!Job) throw new UnknownJob(`Job ${JSON.stringify(name.slice(0, 80))} needs a matching file under app/jobs.`);
  return () => new Job({ jobId }).perform(...args);
}
