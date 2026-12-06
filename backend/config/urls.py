from django.urls import include, path, re_path

from config.spa import index

urlpatterns = [
    path("api/", include("planner.api.urls")),
    re_path(r"^(?!api/).*$", index),
]

handler404 = "planner.api.exceptions.not_found_view"
handler500 = "planner.api.exceptions.server_error_view"
