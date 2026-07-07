from django.contrib import admin

from model_mgr.models import ModelEvaluation, ModelVersion


class ModelEvaluationInline(admin.TabularInline):
    model = ModelEvaluation
    extra = 0
    readonly_fields = ("evaluated_at",)


@admin.register(ModelVersion)
class ModelVersionAdmin(admin.ModelAdmin):
    list_display = (
        "id",
        "name",
        "is_active",
        "train_acc",
        "val_acc",
        "test_acc",
        "trained_at",
    )
    list_filter = ("is_active",)
    inlines = [ModelEvaluationInline]


@admin.register(ModelEvaluation)
class ModelEvaluationAdmin(admin.ModelAdmin):
    list_display = ("id", "model", "evaluated_at")
    list_filter = ("model",)
