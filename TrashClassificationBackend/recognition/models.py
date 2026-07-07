from django.conf import settings
from django.db import models

from garbage.models import GarbageCategory, GarbageMajorClass
from model_mgr.models import ModelVersion


class RecognitionRecord(models.Model):
    """用户上传识别历史。"""

    class Source(models.TextChoices):
        UPLOAD = "upload", "本地上传"
        CAMERA = "camera", "拍照上传"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recognition_records",
        verbose_name="用户",
    )
    image_path = models.CharField("上传图片路径", max_length=512)
    predicted_category = models.ForeignKey(
        GarbageCategory,
        on_delete=models.SET_NULL,
        null=True,
        related_name="recognition_records",
        verbose_name="预测细分类",
    )
    major_class = models.ForeignKey(
        GarbageMajorClass,
        on_delete=models.SET_NULL,
        null=True,
        related_name="recognition_records",
        verbose_name="预测大类",
        help_text="冗余字段，便于统计",
    )
    confidence = models.FloatField("置信度")
    top3_json = models.JSONField("Top-3 结果", default=list)
    model = models.ForeignKey(
        ModelVersion,
        on_delete=models.SET_NULL,
        null=True,
        related_name="recognition_records",
        verbose_name="使用模型",
    )
    source = models.CharField(
        "上传方式",
        max_length=16,
        choices=Source.choices,
        default=Source.UPLOAD,
    )
    inference_ms = models.PositiveIntegerField("推理耗时(ms)", null=True, blank=True)
    corrected_category = models.ForeignKey(
        GarbageCategory,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="corrected_recognition_records",
        verbose_name="修正后细分类",
    )
    corrected_major_class = models.ForeignKey(
        GarbageMajorClass,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="corrected_recognition_records",
        verbose_name="修正后大类",
        help_text="冗余字段，便于统计",
    )
    corrected_at = models.DateTimeField("修正时间", null=True, blank=True)
    corrected_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="recognition_corrections",
        verbose_name="修正人",
    )
    created_at = models.DateTimeField("识别时间", auto_now_add=True)

    class Meta:
        db_table = "recognition_record"
        verbose_name = "识别记录"
        verbose_name_plural = verbose_name
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["created_at"]),
            models.Index(fields=["major_class"]),
            models.Index(fields=["predicted_category"]),
            models.Index(fields=["corrected_category"]),
            models.Index(fields=["user", "created_at"]),
        ]

    @property
    def is_corrected(self) -> bool:
        return self.corrected_category_id is not None

    @property
    def effective_category(self):
        return self.corrected_category or self.predicted_category

    @property
    def effective_major_class(self):
        return self.corrected_major_class or self.major_class

    def __str__(self):
        category_name = (
            self.predicted_category.name if self.predicted_category else "未知"
        )
        return f"#{self.pk} {category_name} ({self.confidence:.2%})"
