"""从算法评估 JSON 导入模型准确率与混淆矩阵。"""

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand
from django.db import transaction

from model_mgr.models import ModelEvaluation, ModelVersion


class Command(BaseCommand):
    help = (
        "将算法导出的评估结果写入 model_version 与 model_evaluation，"
        "供统计页「模型准确率」「混淆矩阵」使用"
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--file",
            type=str,
            required=True,
            help="评估 JSON 路径（由 algorithm/export_metrics_for_backend.py 生成）",
        )
        parser.add_argument(
            "--model-id",
            type=int,
            default=0,
            help="目标模型 ID；默认更新当前 is_active=true 的模型",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="只预览，不写入数据库",
        )

    def handle(self, *args, **options):
        file_path = Path(options["file"]).resolve()
        if not file_path.is_file():
            self.stderr.write(self.style.ERROR(f"找不到文件: {file_path}"))
            return

        with file_path.open(encoding="utf-8") as f:
            payload = json.load(f)

        model_id = options["model_id"]
        if model_id:
            model = ModelVersion.objects.filter(pk=model_id).first()
        else:
            model = ModelVersion.objects.filter(is_active=True).first()

        if not model:
            self.stderr.write(self.style.ERROR("未找到目标模型，请先注册并启用模型"))
            return

        train_acc = payload.get("train_acc")
        val_acc = payload.get("val_acc")
        test_acc = payload.get("test_acc")
        confusion_matrix = payload.get("confusion_matrix") or {}
        report_json = payload.get("report_json") or {}

        self.stdout.write(f"目标模型: [{model.id}] {model.name}")
        self.stdout.write(
            f"准确率 train={train_acc} val={val_acc} test={test_acc}"
        )
        labels = confusion_matrix.get("labels") or []
        matrix = confusion_matrix.get("matrix") or []
        self.stdout.write(
            f"混淆矩阵: {len(labels)} 类, matrix {len(matrix)}x"
            f"{len(matrix[0]) if matrix else 0}"
        )

        if options["dry_run"]:
            self.stdout.write(self.style.SUCCESS("预览完成（未写入）"))
            return

        with transaction.atomic():
            fields = []
            if train_acc is not None:
                model.train_acc = train_acc
                fields.append("train_acc")
            if val_acc is not None:
                model.val_acc = val_acc
                fields.append("val_acc")
            if test_acc is not None:
                model.test_acc = test_acc
                fields.append("test_acc")
            if fields:
                model.save(update_fields=fields)

            evaluation = ModelEvaluation.objects.create(
                model=model,
                confusion_matrix=confusion_matrix,
                report_json=report_json,
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"已写入 model_evaluation #{evaluation.id}，"
                f"统计接口 GET /api/v1/stats/model-accuracy/ 与 "
                f"/api/v1/stats/confusion-matrix/ 将返回新数据"
            )
        )
