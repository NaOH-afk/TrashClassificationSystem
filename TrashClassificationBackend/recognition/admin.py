from django.contrib import admin

from recognition.models import RecognitionRecord


@admin.register(RecognitionRecord)
class RecognitionRecordAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "user",
        "predicted_category",
        "corrected_category",
        "major_class",
        "confidence",
        "source",
        "inference_ms",
        "created_at",
    )
    list_filter = ("major_class", "source", "created_at", "corrected_category")
    readonly_fields = ("created_at",)
