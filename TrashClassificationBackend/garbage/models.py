from django.db import models


class GarbageMajorClass(models.Model):
    """四大类：可回收、厨余、有害、其他。"""

    name = models.CharField("大类名称", max_length=32)
    code = models.CharField(
        "大类编码",
        max_length=16,
        unique=True,
        help_text="如 recyclable, kitchen, hazardous, other",
    )

    class Meta:
        db_table = "garbage_major_class"
        verbose_name = "垃圾大类"
        verbose_name_plural = verbose_name
        ordering = ["id"]

    def __str__(self):
        return self.name


class GarbageCategory(models.Model):
    """细分类：塑料瓶、电池、果皮等。"""

    major_class = models.ForeignKey(
        GarbageMajorClass,
        on_delete=models.PROTECT,
        related_name="categories",
        verbose_name="所属大类",
    )
    name = models.CharField("细分类名称", max_length=64)
    code = models.CharField(
        "细分类编码",
        max_length=64,
        unique=True,
        blank=True,
        help_text="与算法 label 映射，避免 ID 不一致",
    )
    description = models.TextField("类别说明", blank=True)
    disposal_tip = models.TextField("投放提示", blank=True)
    is_active = models.BooleanField("是否启用", default=True)

    class Meta:
        db_table = "garbage_category"
        verbose_name = "垃圾细分类"
        verbose_name_plural = verbose_name
        ordering = ["major_class_id", "name"]
        constraints = [
            models.UniqueConstraint(
                fields=["major_class", "name"],
                name="uniq_category_name_per_major",
            ),
        ]

    def __str__(self):
        return f"{self.major_class.name} - {self.name}"


class Sample(models.Model):
    """样本元数据（图片路径与划分，由算法侧准备、后端入库）。"""

    class Split(models.TextChoices):
        TRAIN = "train", "训练集"
        VAL = "val", "验证集"
        TEST = "test", "测试集"

    category = models.ForeignKey(
        GarbageCategory,
        on_delete=models.PROTECT,
        related_name="samples",
        verbose_name="细分类",
    )
    file_path = models.CharField("图片路径", max_length=512)
    split = models.CharField(
        "数据集划分",
        max_length=8,
        choices=Split.choices,
        default=Split.TRAIN,
    )
    source = models.CharField(
        "数据来源",
        max_length=64,
        blank=True,
        help_text="如 TrashNet、华为数据集",
    )
    quality_score = models.FloatField("质量评分", null=True, blank=True)
    is_deleted = models.BooleanField("逻辑删除", default=False)
    created_at = models.DateTimeField("创建时间", auto_now_add=True)

    class Meta:
        db_table = "sample"
        verbose_name = "样本"
        verbose_name_plural = verbose_name
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["category"]),
            models.Index(fields=["split"]),
            models.Index(fields=["is_deleted"]),
        ]

    def __str__(self):
        return f"{self.category.name} - {self.file_path}"
