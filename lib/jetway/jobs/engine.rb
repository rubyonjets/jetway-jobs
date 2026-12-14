require "rails/engine"

module Jetway
  module Jobs
    class Engine < Rails::Engine
      initializer "jetway.jobs.routes" do |app|
        worker_path = ENV["AWS_LWA_PASS_THROUGH_PATH"].presence || "/jetway/jobs"

        app.routes.prepend do
          mount Jetway::Jobs::Engine, at: worker_path, as: :jetway_worker_jobs
        end
      end
    end
  end
end
