from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True

    dependencies = []

    operations = [
        migrations.CreateModel(
            name="AiAnalysisSetting",
            fields=[
                (
                    "id",
                    models.BigAutoField(
                        auto_created=True,
                        primary_key=True,
                        serialize=False,
                        verbose_name="ID",
                    ),
                ),
                (
                    "active_model_id",
                    models.CharField(
                        default="qwen",
                        help_text="对应 settings.OLLAMA_ANALYSIS_PRESETS 中的 id",
                        max_length=32,
                        verbose_name="当前模型预设 ID",
                    ),
                ),
                (
                    "updated_at",
                    models.DateTimeField(auto_now=True, verbose_name="更新时间"),
                ),
            ],
            options={
                "verbose_name": "AI 分析配置",
                "verbose_name_plural": "AI 分析配置",
                "db_table": "ai_analysis_setting",
            },
        ),
    ]
