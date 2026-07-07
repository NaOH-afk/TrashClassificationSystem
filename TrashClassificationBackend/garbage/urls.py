from django.urls import include, path
from rest_framework.routers import DefaultRouter

from garbage.sample_views import (
    AdminSampleBulkDeleteView,
    AdminSampleDetailView,
    AdminSampleExportView,
    AdminSampleImageView,
    AdminSampleImportView,
    AdminSampleListView,
    AdminSampleScanImportView,
    AdminSampleStatsView,
    AdminSampleUploadView,
)
from garbage.views import (
    AdminCategoryViewSet,
    AdminMajorClassViewSet,
    CategoryListView,
    CategorySearchView,
)

router = DefaultRouter()
router.register(
    r"admin/major-classes", AdminMajorClassViewSet, basename="admin-major-class"
)
router.register(
    r"admin/categories", AdminCategoryViewSet, basename="admin-category"
)

urlpatterns = [
    path("categories/", CategoryListView.as_view(), name="category-list"),
    path("categories/search/", CategorySearchView.as_view(), name="category-search"),
    path(
        "admin/samples/bulk-delete/",
        AdminSampleBulkDeleteView.as_view(),
        name="admin-sample-bulk-delete",
    ),
    path(
        "admin/samples/bulk-delete",
        AdminSampleBulkDeleteView.as_view(),
        name="admin-sample-bulk-delete-no-slash",
    ),
    path(
        "admin/samples/upload/",
        AdminSampleUploadView.as_view(),
        name="admin-sample-upload",
    ),
    path(
        "admin/samples/scan-import/",
        AdminSampleScanImportView.as_view(),
        name="admin-sample-scan-import",
    ),
    path(
        "admin/samples/import/",
        AdminSampleImportView.as_view(),
        name="admin-sample-import",
    ),
    path(
        "admin/samples/stats/",
        AdminSampleStatsView.as_view(),
        name="admin-sample-stats",
    ),
    path(
        "admin/samples/export/",
        AdminSampleExportView.as_view(),
        name="admin-sample-export",
    ),
    path(
        "admin/samples/image/",
        AdminSampleImageView.as_view(),
        name="admin-sample-image",
    ),
    path(
        "admin/samples/<int:pk>/",
        AdminSampleDetailView.as_view(),
        name="admin-sample-detail",
    ),
    path("admin/samples/", AdminSampleListView.as_view(), name="admin-sample-list"),
    path("", include(router.urls)),
]
