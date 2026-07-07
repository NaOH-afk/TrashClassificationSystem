from django.urls import include, path

urlpatterns = [
    path("", include("common.urls")),
    path("auth/", include("users.urls")),
    path("", include("garbage.urls")),
    path("", include("recognition.urls")),
    path("", include("analytics.urls")),
    path("", include("model_mgr.urls")),
]
