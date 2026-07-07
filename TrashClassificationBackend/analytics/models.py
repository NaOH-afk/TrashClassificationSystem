from django.db import models


class AiAnalysisSetting(models.Model):
    """管理端 AI 分析当前使用的 Ollama 模型（单例配置）。"""

    SINGLETON_PK = 1

    active_model_id = models.CharField(
        "当前模型预设 ID",
        max_length=32,
        default="qwen",
        help_text="对应 settings.OLLAMA_ANALYSIS_PRESETS 中的 id",
    )
    updated_at = models.DateTimeField("更新时间", auto_now=True)

    class Meta:
        db_table = "ai_analysis_setting"
        verbose_name = "AI 分析配置"
        verbose_name_plural = verbose_name

    def __str__(self):
        return f"AI 分析模型: {self.active_model_id}"

    @classmethod
    def get_singleton(cls):
        obj, _ = cls.objects.get_or_create(
            pk=cls.SINGLETON_PK,
            defaults={"active_model_id": cls._default_model_id()},
        )
        return obj

    @staticmethod
    def _default_model_id():
        from django.conf import settings

        return getattr(settings, "OLLAMA_DEFAULT_ANALYSIS_MODEL_ID", "qwen")
