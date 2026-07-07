from django.db import models


class ModelVersion(models.Model):
    """模型版本与权重信息。"""

    name = models.CharField("模型名称", max_length=128)
    file_path = models.CharField("权重路径", max_length=512)
    is_active = models.BooleanField("是否当前启用", default=False)
    train_acc = models.FloatField("训练集准确率", null=True, blank=True)
    val_acc = models.FloatField("验证集准确率", null=True, blank=True)
    test_acc = models.FloatField("测试集准确率", null=True, blank=True)
    trained_at = models.DateTimeField("训练时间", null=True, blank=True)
    config_json = models.JSONField("超参数快照", default=dict, blank=True)
    created_at = models.DateTimeField("登记时间", auto_now_add=True)

    class Meta:
        db_table = "model_version"
        verbose_name = "模型版本"
        verbose_name_plural = verbose_name
        ordering = ["-trained_at", "-id"]

    def __str__(self):
        active = " [启用]" if self.is_active else ""
        return f"{self.name}{active}"


class ModelEvaluation(models.Model):
    """模型评估结果（混淆矩阵、分类报告等）。"""

    model = models.ForeignKey(
        ModelVersion,
        on_delete=models.CASCADE,
        related_name="evaluations",
        verbose_name="模型",
    )
    confusion_matrix = models.JSONField("混淆矩阵", default=dict)
    report_json = models.JSONField("分类报告", default=dict)
    evaluated_at = models.DateTimeField("评估时间", auto_now_add=True)

    class Meta:
        db_table = "model_evaluation"
        verbose_name = "模型评估"
        verbose_name_plural = verbose_name
        ordering = ["-evaluated_at"]

    def __str__(self):
        return f"{self.model.name} @ {self.evaluated_at:%Y-%m-%d %H:%M}"
