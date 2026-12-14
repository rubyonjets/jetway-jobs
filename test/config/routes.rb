Rails.application.routes.draw do
  get "/up", to: ->(_request) { [200, {"content-type" => "text/plain"}, ["ok"]] }
end
