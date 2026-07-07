"""从 hierarchical_meta.json 快速补全当前启用模型的准确率（无混淆矩阵）。"""

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction

from model_mgr.models import ModelEvaluation, ModelVersion


class Command(BaseCommand):
    help = "用 hierarchical_meta.json 中的准确率更新启用模型（混淆矩阵仍需运行评估导出脚本）"

    def add_arguments(self, parser):
        parser.add_argument(
            "--meta",
            type=str,
            default="",
            help="hierarchical_meta.json 路径",
        )
        parser.add_argument(
            "--model-id",
            type=int,
            default=0,
            help="目标模型 ID，默认当前启用模型",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
        )

    def handle(self, *args, **options):
        meta_path = Path(options["meta"]) if options["meta"] else (
            Path(settings.BASE_DIR)
            / "inference_service"
            / "algorithm"
            / "models"
            / "hierarchical_meta.json"
        )
        if not meta_path.is_file():
            self.stderr.write(self.style.ERROR(f"找不到: {meta_path}"))
            return

        with meta_path.open(encoding="utf-8") as f:
            meta = json.load(f)

        model_id = options["model_id"]
        model = (
            ModelVersion.objects.filter(pk=model_id).first()
            if model_id
            else ModelVersion.objects.filter(is_active=True).first()
        )
        if not model:
            self.stderr.write(self.style.ERROR("未找到目标模型"))
            return

        level1_acc = meta.get("level1_accuracy")
        level2 = meta.get("level2") or {}
        level2_accs = [block["accuracy"] for block in level2.values() if "accuracy" in block]
        val_acc = round(sum(level2_accs) / len(level2_accs), 4) if level2_accs else None

        report_json = {
            "source": "hierarchical_meta.json",
            "level1_accuracy": level1_acc,
            "level2": {
                name: {"accuracy": block.get("accuracy"), "n_classes": len(block.get("classes", []))}
                for name, block in level2.items()
            },
            "total_subclasses": meta.get("total_subclasses"),
            "note": "混淆矩阵需运行 algorithm/export_metrics_for_backend.py 后 import_model_metrics",
        }

        self.stdout.write(f"模型 [{model.id}] {model.name}")
        self.stdout.write(f"  test_acc <- level1: {level1_acc}")
        self.stdout.write(f"  val_acc  <- level2 均值: {val_acc}")

        if options["dry_run"]:
            return

        with transaction.atomic():
            model.test_acc = level1_acc
            model.val_acc = val_acc
            model.save(update_fields=["test_acc", "val_acc"])
            latest = model.evaluations.order_by("-evaluated_at").first()
            if latest and not (latest.confusion_matrix or {}).get("matrix"):
                latest.report_json = {**(latest.report_json or {}), **report_json}
                latest.save(update_fields=["report_json"])
            elif not latest:
                ModelEvaluation.objects.create(
                    model=model,
                    confusion_matrix={},
                    report_json=report_json,
                )

        self.stdout.write(
            self.style.SUCCESS(
                "准确率已更新；混淆矩阵请运行 export_metrics_for_backend.py "
                "后执行 import_model_metrics"
            )
        )
