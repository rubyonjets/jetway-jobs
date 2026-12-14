Jetway::Jobs::Engine.routes.draw do
  constraints ->(_request) { ENV["JETWAY_WORKER"] == "true" } do
    post "/", to: "jetway/jobs#create"
  end
end
