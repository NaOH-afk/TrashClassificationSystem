"""从算法 hierarchical_meta.json 同步细分类到 garbage_category。"""

import hashlib
import json
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from garbage.models import GarbageCategory, GarbageMajorClass

MAJOR_NAME_TO_CODE = {
    "可回收垃圾": "recyclable",
    "厨余垃圾": "kitchen",
    "有害垃圾": "hazardous",
    "其他垃圾": "other",
}

# 与 load_garbage_seed 保持一致，避免重复创建
KNOWN_CODES = {
    ("recyclable", "塑料瓶"): "plastic_bottle",
    ("recyclable", "纸箱"): "cardboard",
    ("kitchen", "果皮"): "fruit_peel",
    ("hazardous", "电池"): "battery",
    ("hazardous", "灯泡"): "bulb",
    ("other", "烟头"): "cigarette",
    ("other", "烟蒂"): "cigarette",
}

DEFAULT_DISPOSAL_TIPS = {
    "recyclable": "请清洁干燥后投入可回收物收集容器。",
    "kitchen": "请沥干水分后投入厨余垃圾桶。",
    "hazardous": "请投放至有害垃圾专用收集点。",
    "other": "请投入其他垃圾桶。",
}


def _make_code(major_code: str, name: str) -> str:
    key = (major_code, name)
    if key in KNOWN_CODES:
        return KNOWN_CODES[key]
    digest = hashlib.md5(name.encode("utf-8")).hexdigest()[:10]
    return f"{major_code}_{digest}"


class Command(BaseCommand):
    help = "从算法 hierarchical_meta.json 补全/同步细分类（不删除已有记录）"

    def add_arguments(self, parser):
        parser.add_argument(
            "--meta",
            type=str,
            default="",
            help="hierarchical_meta.json 路径，默认 inference_service/algorithm/models/ 下",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="只预览，不写入数据库",
        )
        parser.add_argument(
            "--export-map",
            type=str,
            default="",
            help="导出 name->id 映射 JSON 到指定文件（供 category_map.json 参考）",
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
            self.stderr.write(self.style.ERROR(f"找不到文件: {meta_path}"))
            return

        with meta_path.open(encoding="utf-8") as f:
            meta = json.load(f)

        created = 0
        updated = 0
        skipped = 0
        name_id_map = {}

        for major_name, block in meta.get("level2", {}).items():
            major_code = MAJOR_NAME_TO_CODE.get(major_name)
            if not major_code:
                self.stderr.write(self.style.WARNING(f"跳过未知大类: {major_name}"))
                continue

            major, _ = GarbageMajorClass.objects.get_or_create(
                code=major_code,
                defaults={"name": major_name},
            )
            if major.name != major_name:
                major.name = major_name
                if not options["dry_run"]:
                    major.save(update_fields=["name"])

            for class_name in block.get("classes", []):
                code = _make_code(major_code, class_name)
                defaults = {
                    "major_class": major,
                    "description": f"{major_name} — {class_name}",
                    "disposal_tip": DEFAULT_DISPOSAL_TIPS.get(major_code, ""),
                    "is_active": True,
                }

                existing = GarbageCategory.objects.filter(
                    major_class=major, name=class_name
                ).first()
                if existing:
                    skipped += 1
                    name_id_map[class_name] = {
                        "fine_class_id": existing.id,
                        "code": existing.code,
                        "name": existing.name,
                    }
                    continue

                by_code = GarbageCategory.objects.filter(code=code).first()
                if by_code:
                    skipped += 1
                    name_id_map[class_name] = {
                        "fine_class_id": by_code.id,
                        "code": by_code.code,
                        "name": by_code.name,
                    }
                    continue

                if options["dry_run"]:
                    self.stdout.write(f"[将创建] {major_name} / {class_name} ({code})")
                    created += 1
                    continue

                cat = GarbageCategory.objects.create(
                    name=class_name,
                    code=code,
                    **defaults,
                )
                created += 1
                name_id_map[class_name] = {
                    "fine_class_id": cat.id,
                    "code": cat.code,
                    "name": cat.name,
                }

        if not options["dry_run"]:
            for row in GarbageCategory.objects.select_related("major_class").order_by(
                "id"
            ):
                name_id_map[row.name] = {
                    "fine_class_id": row.id,
                    "code": row.code,
                    "name": row.name,
                }

        self.stdout.write(
            self.style.SUCCESS(
                f"完成：新增 {created}，跳过已存在 {skipped}，更新 {updated}"
                + ("（预览模式）" if options["dry_run"] else "")
            )
        )
        self.stdout.write(f"当前细分类总数: {GarbageCategory.objects.count()}")

        if options["export_map"]:
            out = Path(options["export_map"])
            payload = {"categories": name_id_map}
            out.write_text(
                json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
            )
            self.stdout.write(self.style.SUCCESS(f"已导出映射: {out}"))
