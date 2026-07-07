from django.apps import AppConfig


class GarbageConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "garbage"
    verbose_name = "垃圾类别与样本"