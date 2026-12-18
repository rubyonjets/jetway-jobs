# Changelog

## Unreleased

- Allow Rails 7.1 through 8.1 with Ruby 3.2 or newer.
- Require Zeitwerk 2.6.9 or newer so job discovery can resolve files under
  `app/jobs` without failing a worker request.

## 0.1.0 - 2026-12-14

- Added a Rails engine that automatically mounts the worker endpoint at
  `/jetway/jobs` or the configured `worker.path`. The endpoint accepts
  requests only in the Jetway worker.
- Dispatch SQS batches to Active Job. The worker discovers concrete jobs in
  `app/jobs` by default. Apps can provide an explicit allowlist or use an
  empty list to disable Active Job dispatch.
- Resolve schedules by naming convention, so a schedule named `demo` runs
  `DemoJob` with the scheduled timestamp. Apps can override a schedule with
  a custom handler.
- Validate the whole batch before running jobs. An unmatched schedule logs
  the schedule name and expected job class, then returns HTTP 422.
