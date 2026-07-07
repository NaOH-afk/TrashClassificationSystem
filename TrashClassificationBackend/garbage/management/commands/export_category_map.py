"""从 garbage_category 导出 inference_service/category_map.json。"""

import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from garbage.models import GarbageCategory


class Command(BaseCommand):
    help = "生成推理服务 category_map.json（65 类 id 与数据库对齐）"

    def add_arguments(self, parser):
        parser.add_argument(
            "--output",
            type=str,
            default="",
            help="输出路径，默认 inference_service/category_map.json",
        )

    def handle(self, *args, **options):
        out = Path(options["output"]) if options["output"] else (
            Path(settings.BASE_DIR) / "inference_service" / "category_map.json"
        )

        categories = {}
        for cat in GarbageCategory.objects.filter(is_active=True).order_by("id"):
            categories[cat.name] = {
                "fine_class_id": cat.id,
                "code": cat.code,
                "name": cat.name,
            }

        payload = {
            "_comment": (
                "由 export_category_map 从 garbage_category 生成；"
                "修改类别后请重新执行并重建 inference Docker"
            ),
            "categories": categories,
            "aliases": {
                "烟蒂": "烟头",
                "废旧蓄电池": "电池",
                "荧光灯管": "灯泡",
            },
        }
        out.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
        self.stdout.write(
            self.style.SUCCESS(f"已写入 {len(categories)} 类 → {out}")
        )
        self.stdout.write("请重建推理 Docker: cd inference_service && docker build ...")
