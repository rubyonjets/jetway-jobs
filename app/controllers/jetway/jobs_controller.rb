require "time"

module Jetway
  class JobsController < ActionController::API
    SCHEDULE_NAME = /\A[a-z][a-z0-9_-]{0,63}\z/

    def create
      jobs = jobs_to_run
      return head :unprocessable_entity unless jobs

      jobs.each(&:call)
      head :no_content
    end

    private

    def jobs_to_run
      event = JSON.parse(request.raw_post)
      records = event["Records"] if event.is_a?(Hash)
      return unless records.is_a?(Array) && records.any?

      jobs = records.map do |record|
        next unless record.is_a?(Hash) && record["eventSource"] == "aws:sqs" && record["body"].is_a?(String)

        job_to_run(JSON.parse(record["body"]))
      end
      jobs if jobs.all?
    rescue JSON::ParserError
      nil
    end

    def job_to_run(payload)
      return unless payload.is_a?(Hash)
      return scheduled_job(payload) if payload["type"] == "jetway.schedule.v1"

      return unless job_class_for(payload["job_class"])

      -> { ActiveJob::Base.execute(payload) }
    end

    def job_class_for(name)
      return unless name.is_a?(String)

      configured = Rails.application.config.x.jetway.job_classes
      if configured.nil?
        path = application_job_paths[name]
        return unless path
      else
        return unless Array(configured).include?(name)
      end

      job = name.safe_constantize
      return unless job.is_a?(Class) && job < ActiveJob::Base && job.name == name
      return if job.name.demodulize == "ApplicationJob" || (job.respond_to?(:abstract_class?) && job.abstract_class?)
      return unless job.method_defined?(:perform) || job.private_method_defined?(:perform)
      return if job.instance_method(:perform).owner == ActiveJob::Base.instance_method(:perform).owner
      return job unless path

      source = Object.const_source_location(name)&.first
      job if source && File.identical?(path, source)
    end

    def application_job_paths
      @application_job_paths ||= Rails.root.join("app/jobs").glob("**/*.rb").to_h do |path|
        [Rails.autoloaders.main.cpath_expected_at(path), path]
      end
    end

    def scheduled_job(payload)
      name = payload["name"]
      scheduled_at = payload["scheduled_at"]
      return unless name.is_a?(String) && scheduled_at.is_a?(String)

      Time.iso8601(scheduled_at)
      handlers = Rails.application.config.x.jetway.schedule_handlers&.call
      if handlers&.key?(name)
        handler = handlers[name]
        return -> { handler.call(scheduled_at) } if handler.respond_to?(:call)

        return
      end

      return unless SCHEDULE_NAME.match?(name)

      job_name = "#{name.tr("-", "_").camelize}Job"
      job = job_class_for(job_name)
      return -> { job.perform_now(scheduled_at) } if job

      Rails.logger.error(
        "[Jetway Jobs] Schedule #{name.inspect} could not resolve #{job_name}. " \
        "Check app/jobs, config.x.jetway.job_classes, or config.x.jetway.schedule_handlers."
      )
      nil
    rescue ArgumentError
      nil
    end
  end
end
