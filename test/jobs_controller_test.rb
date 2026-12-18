ENV["RAILS_ENV"] = "test"

require "minitest/autorun"
require "rails"
require "action_controller/railtie"
require "active_job/railtie"
require "rack/mock"
require "stringio"
require "jetway-jobs"

PERFORMED_JOBS = []
WORKER_LOG = StringIO.new

class OutsideJob < ActiveJob::Base
  def perform(message)
    PERFORMED_JOBS << message
  end
end

class WorkerTestApp < Rails::Application
  config.root = __dir__
  config.load_defaults Rails.gem_version.segments.first(2).join(".")
  config.eager_load = ENV["EAGER_LOAD"] == "1"
  config.logger = Logger.new(WORKER_LOG)
  config.secret_key_base = "jetway-jobs-fixture"
  config.x.jetway.schedule_handlers = -> { {"tick" => ->(time) { PERFORMED_JOBS << time }} }
end

Rails.application.initialize!

class JobsControllerTest < Minitest::Test
  WORKER_PATH = ENV.fetch("AWS_LWA_PASS_THROUGH_PATH", "/jetway/jobs")

  def setup
    @previous_worker = ENV["JETWAY_WORKER"]
    ENV["JETWAY_WORKER"] = "true"
    @config = Rails.application.config.x.jetway
    @config.job_classes = nil
    @previous_handlers = @config.schedule_handlers
    PERFORMED_JOBS.clear
  end

  def teardown
    ENV["JETWAY_WORKER"] = @previous_worker
    @config.schedule_handlers = @previous_handlers
  end

  def test_discovers_namespaced_jobs
    assert_equal 204, deliver(job_payload("Reports::DemoJob")).status
    assert_equal ["hello"], PERFORMED_JOBS
  end

  def test_worker_route_does_not_handle_web_requests
    ENV["JETWAY_WORKER"] = "false"
    assert_equal 404, deliver(job_payload("Reports::DemoJob")).status
    assert_empty PERFORMED_JOBS
  end

  def test_engine_does_not_displace_application_routes
    assert_equal 200, Rack::MockRequest.new(Rails.application).get("/up").status
  end

  def test_custom_path_replaces_the_default_route
    return if WORKER_PATH == "/jetway/jobs"

    assert_equal 404, deliver(job_payload("Reports::DemoJob"), path: "/jetway/jobs").status
    assert_empty PERFORMED_JOBS
  end

  def test_rejects_base_classes_jobs_outside_app_jobs_and_unknown_jobs
    %w[ApplicationJob AbstractJob UnimplementedJob OutsideJob UnknownJob].each do |name|
      assert_equal 422, deliver(job_payload("Reports::DemoJob"), job_payload(name)).status, name
    end
    assert_empty PERFORMED_JOBS
  end

  def test_explicit_override_replaces_discovery_and_still_rejects_abstract_jobs
    @config.job_classes = %w[OutsideJob AbstractJob]
    assert_equal 422, deliver(job_payload("Reports::DemoJob")).status
    assert_equal 422, deliver(job_payload("AbstractJob")).status
    assert_empty PERFORMED_JOBS
    assert_equal 204, deliver(job_payload("OutsideJob")).status
    assert_equal ["hello"], PERFORMED_JOBS
  end

  def test_empty_override_disables_active_jobs_but_allows_schedules
    @config.job_classes = []
    assert_equal 422, deliver(job_payload("Reports::DemoJob")).status
    assert_equal 422, deliver(schedule_payload("demo")).status
    assert_equal 204, deliver(schedule_payload("tick")).status
    assert_equal ["2026-12-14T19:00:00Z"], PERFORMED_JOBS
  end

  def test_runs_conventional_schedule_and_ordinary_jobs_in_the_same_batch
    assert_equal 204, deliver(job_payload("Reports::DemoJob"), schedule_payload("demo")).status
    assert_equal ["hello", "2026-12-14T19:00:00Z"], PERFORMED_JOBS
  end

  def test_conventional_schedule_names_accept_underscores_and_hyphens
    schedules = %w[demo_tick demo-tick].map { |name| schedule_payload(name) }
    assert_equal 204, deliver(*schedules).status
    assert_equal ["2026-12-14T19:00:00Z"] * 2, PERFORMED_JOBS
  end

  def test_explicit_schedule_handler_takes_precedence_over_the_convention
    @config.schedule_handlers = -> { {"demo" => ->(time) { PERFORMED_JOBS << "override #{time}" }} }
    assert_equal 204, deliver(schedule_payload("demo")).status
    assert_equal ["override 2026-12-14T19:00:00Z"], PERFORMED_JOBS
  end

  def test_rejects_malformed_or_disallowed_conventional_schedules
    %w[missing application reports/demo].each do |name|
      assert_equal 422, deliver(job_payload("Reports::DemoJob"), schedule_payload(name)).status
    end
    assert_equal 422, deliver(schedule_payload("demo", time: "invalid")).status
    @config.job_classes = %w[OutsideJob]
    assert_equal 422, deliver(schedule_payload("demo")).status
    assert_empty PERFORMED_JOBS
  end

  def test_logs_an_actionable_error_for_an_unmatched_schedule
    @config.job_classes = %w[Reports::DemoJob]
    WORKER_LOG.truncate(0)
    WORKER_LOG.rewind

    assert_equal 422, deliver(job_payload("Reports::DemoJob"), schedule_payload("demo")).status
    assert_empty PERFORMED_JOBS
    assert_includes WORKER_LOG.string, '[Jetway Jobs] Schedule "demo" could not resolve DemoJob. ' \
      "Check app/jobs, config.x.jetway.job_classes, or config.x.jetway.schedule_handlers."
  end

  private

  def job_payload(name)
    {"job_class" => name, "queue_name" => "default", "arguments" => ["hello"]}
  end

  def schedule_payload(name, time: "2026-12-14T19:00:00Z")
    {"type" => "jetway.schedule.v1", "name" => name, "scheduled_at" => time}
  end

  def deliver(*payloads, path: WORKER_PATH)
    records = payloads.map { |payload| {"eventSource" => "aws:sqs", "body" => JSON.generate(payload)} }
    Rack::MockRequest.new(Rails.application).post(path,
      :input => JSON.generate("Records" => records), "CONTENT_TYPE" => "application/json")
  end
end
