"""注册真实分层模型与 Stub 测试模型，并写入推理服务 URL。"""

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction
from django.utils import timezone

from model_mgr.models import ModelVersion


class Command(BaseCommand):
    help = (
        "注册/更新 hierarchical 真实模型与 stub 固定纸箱模型，"
        "config_json.inference_url 供识别时路由到对应 Docker 服务"
    )

    REAL_MODEL_NAME = "hierarchical-mobilenet-v1"
    STUB_MODEL_NAME = "stub-fixed-cardboard-v1"

    def add_arguments(self, parser):
        parser.add_argument(
            "--activate",
            choices=("real", "stub", "none"),
            default="none",
            help="将哪个模型设为当前启用（默认 none，不改动当前启用状态）",
        )
        parser.add_argument(
            "--with-real",
            action="store_true",
            help="同时注册 hierarchical-mobilenet-v1 真实模型（默认仅注册 Stub）",
        )
        parser.add_argument(
            "--real-url",
            type=str,
            default="",
            help="真实推理 URL，默认 settings.INFERENCE_SERVICE_URL",
        )
        parser.add_argument(
            "--stub-url",
            type=str,
            default="",
            help="Stub 推理 URL，默认 settings.INFERENCE_STUB_SERVICE_URL",
        )

    def handle(self, *args, **options):
        real_url = options["real_url"] or settings.INFERENCE_SERVICE_URL
        stub_url = options["stub_url"] or settings.INFERENCE_STUB_SERVICE_URL
        meta = self._load_hierarchical_meta()

        real_defaults = {
            "file_path": "inference_service/algorithm/models",
            "train_acc": meta.get("level1_accuracy"),
            "val_acc": None,
            "test_acc": meta.get("level1_accuracy"),
            "trained_at": timezone.now(),
            "config_json": {
                "backend": "hierarchical",
                "inference_url": real_url,
                "architecture": "hierarchical_mobilenet",
                "total_subclasses": meta.get("total_subclasses"),
            },
            "is_active": False,
        }

        stub_defaults = {
            "file_path": "models/stub/fixed_cardboard",
            "train_acc": 1.0,
            "val_acc": 1.0,
            "test_acc": 1.0,
            "trained_at": timezone.now(),
            "config_json": {
                "backend": "stub",
                "inference_url": stub_url,
                "stub_class_code": "cardboard",
                "stub_class_name": "纸箱",
                "note": "固定返回纸箱，仅用于验证模型切换链路",
            },
            "is_active": False,
        }

        with transaction.atomic():
            stub_model, stub_created = ModelVersion.objects.update_or_create(
                name=self.STUB_MODEL_NAME,
                defaults=stub_defaults,
            )

            real_model = None
            real_created = False
            if options["with_real"]:
                real_model, real_created = ModelVersion.objects.update_or_create(
                    name=self.REAL_MODEL_NAME,
                    defaults=real_defaults,
                )

            activate = options["activate"]
            if activate != "none":
                ModelVersion.objects.update(is_active=False)
                if activate == "stub":
                    target = stub_model
                elif real_model:
                    target = real_model
                else:
                    self.stderr.write(
                        self.style.ERROR(
                            "指定 --activate real 时需同时加 --with-real"
                        )
                    )
                    return
                target.is_active = True
                target.save(update_fields=["is_active"])

        if real_model:
            self.stdout.write(
                self.style.SUCCESS(
                    f"真实模型 [{'新建' if real_created else '更新'}] "
                    f"[{real_model.id}] {real_model.name} -> {real_url}"
                )
            )
        self.stdout.write(
            self.style.SUCCESS(
                f"Stub 模型 [{'新建' if stub_created else '更新'}] "
                f"[{stub_model.id}] {stub_model.name} -> {stub_url}"
            )
        )
        active = ModelVersion.objects.filter(is_active=True).first()
        if active:
            self.stdout.write(
                self.style.SUCCESS(f"当前启用: [{active.id}] {active.name}")
            )
        else:
            self.stdout.write("当前无启用模型（--activate none）")

        self.stdout.write(
            "\n下一步:\n"
            "  1. docker compose up -d\n"
            "  2. .env 设置 INFERENCE_USE_MOCK=false\n"
            "  3. 管理端切换模型后上传图片验证识别结果\n"
        )

    def _load_hierarchical_meta(self) -> dict:
        path = (
            Path(settings.BASE_DIR)
            / "inference_service"
            / "algorithm"
            / "models"
            / "hierarchical_meta.json"
        )
        if not path.is_file():
            return {}
        with path.open(encoding="utf-8") as f:
            return json.load(f)
