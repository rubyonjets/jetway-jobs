class ApplicationJob < ActiveJob::Base
  def perform(message)
    PERFORMED_JOBS << message
  end
end
