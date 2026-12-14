class AbstractJob < ApplicationJob
  def self.abstract_class?
    true
  end
end
