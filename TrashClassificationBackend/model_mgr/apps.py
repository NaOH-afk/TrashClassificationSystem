from django.apps import AppConfig


class ModelMgrConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "model_mgr"
    verbose_name = "模型管理"