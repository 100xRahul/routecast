from django.urls import include, path

urlpatterns = [path("api/", include("planner.api.urls"))]

handler404 = "planner.api.exceptions.not_found_view"
handler500 = "planner.api.exceptions.server_error_view"
