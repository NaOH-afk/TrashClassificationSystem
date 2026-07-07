from rest_framework import serializers

from garbage.models import GarbageCategory
from garbage.serializers import GarbageCategorySerializer, GarbageMajorClassSerializer
from recognition.models import RecognitionRecord


class RecognitionCorrectSerializer(serializers.Serializer):
    category_id = serializers.IntegerField()

    def validate_category_id(self, value):
        category = GarbageCategory.objects.filter(pk=value, is_active=True).first()
        if not category:
            raise serializers.ValidationError("无效的 category_id 或该类别已停用")
        self.context["category"] = category
        return value


class RecognitionRecordSerializer(serializers.ModelSerializer):
    predicted_category = GarbageCategorySerializer(read_only=True)
    major_class = GarbageMajorClassSerializer(read_only=True)
    corrected_category = GarbageCategorySerializer(read_only=True)
    corrected_major_class = GarbageMajorClassSerializer(read_only=True)
    effective_category = serializers.SerializerMethodField()
    effective_major_class = serializers.SerializerMethodField()
    model_name = serializers.CharField(source="model.name", read_only=True, default=None)
    corrected_by_username = serializers.CharField(
        source="corrected_by.username", read_only=True, default=None
    )
    is_corrected = serializers.SerializerMethodField()
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = RecognitionRecord
        fields = (
            "id",
            "image_path",
            "image_url",
            "predicted_category",
            "major_class",
            "corrected_category",
            "corrected_major_class",
            "effective_category",
            "effective_major_class",
            "is_corrected",
            "corrected_at",
            "corrected_by",
            "corrected_by_username",
            "confidence",
            "top3_json",
            "model",
            "model_name",
            "source",
            "inference_ms",
            "created_at",
        )

    def get_effective_category(self, obj):
        category = obj.effective_category
        if not category:
            return None
        return GarbageCategorySerializer(category).data

    def get_effective_major_class(self, obj):
        major = obj.effective_major_class
        if not major:
            return None
        return GarbageMajorClassSerializer(major).data

    def get_is_corrected(self, obj):
        return obj.is_corrected

    def get_image_url(self, obj):
        request = self.context.get("request")
        if not obj.image_path:
            return None
        url = f"/media/{obj.image_path}"
        if request:
            return request.build_absolute_uri(url)
        return url


class RecognizeResultSerializer(serializers.Serializer):
    record_id = serializers.IntegerField()
    major_class = serializers.CharField()
    major_class_code = serializers.CharField()
    fine_class = serializers.CharField()
    fine_class_code = serializers.CharField()
    confidence = serializers.FloatField()
    top3 = serializers.ListField()
    inference_ms = serializers.IntegerField()
    image_url = serializers.CharField()
    mock = serializers.BooleanField(required=False)
    inference_backend = serializers.CharField(required=False, allow_null=True)
    model_name = serializers.CharField(required=False, allow_null=True)
    model_id = serializers.IntegerField(required=False, allow_null=True)
