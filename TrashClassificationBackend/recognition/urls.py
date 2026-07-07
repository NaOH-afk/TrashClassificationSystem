from django.urls import path

from recognition.views import (
    RecognitionRecordBulkDeleteView,
    RecognitionRecordCorrectView,
    RecognitionRecordDetailView,
    RecognitionRecordListView,
    RecognizeView,
)

urlpatterns = [
    path("recognize/", RecognizeView.as_view(), name="recognize"),
    path("records/", RecognitionRecordListView.as_view(), name="record-list"),
    path(
        "records/bulk-delete/",
        RecognitionRecordBulkDeleteView.as_view(),
        name="record-bulk-delete",
    ),
    path(
        "records/<int:pk>/correct/",
        RecognitionRecordCorrectView.as_view(),
        name="record-correct",
    ),
    path(
        "records/<int:pk>/",
        RecognitionRecordDetailView.as_view(),
        name="record-detail",
    ),
]
