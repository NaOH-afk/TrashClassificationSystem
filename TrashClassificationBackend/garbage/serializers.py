from rest_framework import serializers

from garbage.models import GarbageCategory, GarbageMajorClass, Sample


class GarbageMajorClassSerializer(serializers.ModelSerializer):
    class Meta:
        model = GarbageMajorClass
        fields = ("id", "name", "code")


class GarbageCategorySerializer(serializers.ModelSerializer):
    major_class = GarbageMajorClassSerializer(read_only=True)
    major_class_id = serializers.PrimaryKeyRelatedField(
        queryset=GarbageMajorClass.objects.all(),
        source="major_class",
        write_only=True,
    )

    class Meta:
        model = GarbageCategory
        fields = (
            "id",
            "name",
            "code",
            "description",
            "disposal_tip",
            "is_active",
            "major_class",
            "major_class_id",
        )
        read_only_fields = ("id",)


class SampleSerializer(serializers.ModelSerializer):
    category = GarbageCategorySerializer(read_only=True)
    category_id = serializers.PrimaryKeyRelatedField(
        queryset=GarbageCategory.objects.filter(is_active=True),
        source="category",
    )
    image_url = serializers.SerializerMethodField()

    class Meta:
        model = Sample
        fields = (
            "id",
            "file_path",
            "image_url",
            "split",
            "source",
            "quality_score",
            "is_deleted",
            "created_at",
            "category",
            "category_id",
        )
        read_only_fields = ("id", "created_at", "is_deleted")

    def get_image_url(self, obj):
        from garbage.sample_files import build_sample_image_url

        return build_sample_image_url(obj.file_path, self.context.get("request"))


class SampleImportItemSerializer(serializers.Serializer):
    file_path = serializers.CharField(max_length=512)
    category_id = serializers.IntegerField()
    split = serializers.ChoiceField(choices=Sample.Split.choices, default=Sample.Split.TRAIN)
    source = serializers.CharField(max_length=64, required=False, allow_blank=True, default="")
    quality_score = serializers.FloatField(required=False, allow_null=True)


class SampleBulkImportSerializer(serializers.Serializer):
    samples = SampleImportItemSerializer(many=True, allow_empty=False)

    def validate_samples(self, value):
        if len(value) > 2000:
            raise serializers.ValidationError("单次导入不得超过 2000 条")
        return value
