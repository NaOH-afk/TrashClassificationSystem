from django.urls import path

from model_mgr.views import (
    AdminModelActivateView,
    AdminModelDetailView,
    AdminModelEvaluationView,
    AdminModelListView,
)

urlpatterns = [
    path(
        "admin/models/<int:pk>/activate/",
        AdminModelActivateView.as_view(),
        name="admin-model-activate",
    ),
    path(
        "admin/models/<int:pk>/evaluation/",
        AdminModelEvaluationView.as_view(),
        name="admin-model-evaluation",
    ),
    path(
        "admin/models/<int:pk>/",
        AdminModelDetailView.as_view(),
        name="admin-model-detail",
    ),
    path("admin/models/", AdminModelListView.as_view(), name="admin-model-list"),
]
