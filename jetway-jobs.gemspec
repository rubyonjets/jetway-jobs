Gem::Specification.new do |spec|
  spec.name = "jetway-jobs"
  spec.version = "0.1.0"
  spec.summary = "Run Rails background jobs on AWS Lambda with Jetway"
  spec.description = <<~TEXT
    Jetway Jobs is a Rails engine for serverless background jobs on AWS Lambda.
    It processes Amazon SQS batches with Active Job and runs recurring jobs from
    Amazon EventBridge Scheduler. It sets up the worker route and discovers jobs
    in app/jobs automatically.
  TEXT
  spec.authors = ["Tung Nguyen"]
  spec.homepage = "https://jetway.run"
  spec.license = "MIT"
  source = "https://github.com/rubyonjets/jetway-jobs"
  spec.metadata = {
    "source_code_uri" => "#{source}/tree/v#{spec.version}",
    "changelog_uri" => "#{source}/blob/v#{spec.version}/CHANGELOG.md"
  }
  spec.files = Dir["app/**/*.rb", "config/routes.rb", "lib/**/*.rb", "README.md", "CHANGELOG.md", "LICENSE"]
  spec.required_ruby_version = ">= 3.2"

  spec.add_dependency "activejob", "~> 8.1.0"
  spec.add_dependency "actionpack", "~> 8.1.0"
  spec.add_dependency "railties", "~> 8.1.0"
end
