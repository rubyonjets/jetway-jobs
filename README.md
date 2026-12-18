# Jetway Jobs | Rails background jobs on AWS Lambda

<a href="https://jetway.run/">
  <img src="https://img.boltops.com/tools/jetway/brand/deploy-with-jetway.png"
       alt="Deploy with Jetway" width="164" height="48">
</a>

Jetway Jobs is a Rails engine for running Active Job on a serverless AWS Lambda
worker deployed with Jetway. The worker processes background jobs from Amazon SQS
and runs recurring jobs from Amazon EventBridge Scheduler.

The engine sets up the worker route and discovers your existing jobs in
`app/jobs` automatically. Add a schedule to `jetway.yml` to run a matching
job on an interval.

For Next.js, try the [Jetway Jobs npm preview](packages/nextjs/), which discovers
jobs by filename and generates an App Router worker route.

Follow the [Rails worker guide](https://jetway.run/docs/workers/rails) to set
up SQS, or see the [Rails scheduler guide](https://jetway.run/docs/configuration/schedules/rails)
for recurring jobs.

## Install Jetway Jobs in a Rails app

Add the engine to Gemfile and run `bundle install`. Commit Gemfile.lock so
local development and image builds use the same version.

```ruby
gem "jetway-jobs", "~> 0.1.0"
```

If the app already defines `Jetway::JobsController`, remove it because the
engine provides that controller.
If the app loads its Rails components explicitly, add `require "jetway-jobs"` to
config/application.rb after the Rails railties. A standard Rails app loads
the gem through Bundler.

A Rails engine initializer mounts the engine automatically at `/jetway/jobs`.
Remove any manual mount from config/routes.rb. If you change `worker.path` in
jetway.yml, the route follows the path Jetway passes to the worker.
The endpoint only accepts requests when `JETWAY_WORKER=true`.

The worker discovers Active Job classes under `app/jobs` by default, including
namespaced jobs. It skips `ApplicationJob`, jobs without a `perform`
implementation, and classes that declare `abstract_class?` as true.

The job list is **optional**. Set it in an initializer only if you want to
restrict which jobs the worker runs.

```ruby
Rails.application.config.x.jetway.job_classes = %w[DemoJob]
```

An empty list disables Active Job dispatch and conventional scheduled jobs.

## Schedule a job

Name a schedule after its job in jetway.yml. For example, `demo` runs
`DemoJob.perform_now(scheduled_at)` and `demo_tick` runs `DemoTickJob`.
The job receives the scheduled time as an ISO 8601 string.

```yaml
schedules:
  demo:
    expression: "rate(1 minute)"
```

Schedule handlers are **optional**. Add one only when a schedule needs a
different job or arguments. Explicit handlers take precedence and also work with
`job_classes = []`. The engine looks up the bindings at request time.

```ruby
Rails.application.config.x.jetway.schedule_handlers = -> { ScheduledJobs::HANDLERS }
```

If a schedule has no matching handler or permitted job, the worker returns
HTTP 422 when the message arrives. Look in the worker logs for the schedule
name and the job class the engine tried to resolve.

    [Jetway Jobs] Schedule "demo" could not resolve DemoJob. Check app/jobs, config.x.jetway.job_classes, or config.x.jetway.schedule_handlers.

The engine validates the entire SQS batch before running any jobs. It returns
204 after all jobs complete. If a job raises, the invocation fails and SQS
can retry the batch, including jobs that already ran. Keep jobs idempotent.

The app owns its queue adapter, job classes, schedule bindings, and retry
behavior.

For local engine development, you can temporarily use a Bundler path
dependency. Jetway stages the app directory for the image build, so switch
back to the published gem when building from an app checkout.

The published 0.1.0 gem requires Rails 8.1. The development version targets
Ruby 3.2 or newer and Rails 7.1 through 8.1. Job discovery requires
Zeitwerk 2.6.9 or newer.

Run the engine tests with the app’s Rails version and Minitest installed.

    ruby -Ilib test/jobs_controller_test.rb
    EAGER_LOAD=1 AWS_LWA_PASS_THROUGH_PATH=/custom/jobs ruby -Ilib test/jobs_controller_test.rb

## Release

With Bundler and Rake installed, update the version in the gemspec and
`CHANGELOG.md`, run the tests, and commit the changes. From a clean checkout,
run:

    rake release

Bundler builds the gem, pushes the version tag to GitHub, and publishes to
RubyGems. Complete the RubyGems MFA prompt when asked.

## License

Jetway Jobs is available under the [MIT License](LICENSE).
