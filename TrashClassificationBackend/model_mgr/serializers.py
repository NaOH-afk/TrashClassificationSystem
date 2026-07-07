from rest_framework import serializers

from model_mgr.models import ModelEvaluation, ModelVersion


class ModelEvaluationSerializer(serializers.ModelSerializer):
    class Meta:
        model = ModelEvaluation
        fields = (
            "id",
            "model",
            "confusion_matrix",
            "report_json",
            "evaluated_at",
        )
        read_only_fields = fields


class ModelVersionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ModelVersion
        fields = (
            "id",
            "name",
            "file_path",
            "is_active",
            "train_acc",
            "val_acc",
            "test_acc",
            "trained_at",
            "config_json",
            "created_at",
        )
        read_only_fields = ("id", "created_at", "is_active")
