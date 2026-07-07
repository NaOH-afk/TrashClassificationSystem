"""扫描 media/dataset/processed 目录，批量登记样本元数据。"""

from dataclasses import dataclass, field
from pathlib import Path

from django.conf import settings
from django.db import transaction

from garbage.models import GarbageCategory, Sample

IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}
SPLITS = ("train", "val", "test")

FOLDER_NAME_ALIASES = {
    "烟蒂": ["烟蒂", "烟头"],
}


@dataclass
class ScanImportResult:
    scanned: int = 0
    to_import: int = 0
    skipped_existing: int = 0
    skipped_unmapped: int = 0
    unmapped_folders: list[str] = field(default_factory=list)
    imported: int = 0
    processed_dir: str = ""
    dry_run: bool = True


def _resolve_category(folder_name: str, name_to_category: dict) -> GarbageCategory | None:
    candidates = FOLDER_NAME_ALIASES.get(folder_name, [folder_name])
    for name in candidates:
        category = name_to_category.get(name)
        if category:
            return category
    return None


def _posix_relative(media_root: Path, file_path: Path) -> str:
    return file_path.relative_to(media_root).as_posix()


def scan_dataset_samples(
    *,
    split: str = "all",
    source: str = "algorithm_dataset",
    dry_run: bool = True,
    media_root: Path | str | None = None,
    limit: int = 0,
) -> ScanImportResult:
    """扫描 processed 目录，预览或写入样本表（不复制文件）。"""
    root = Path(media_root or settings.MEDIA_ROOT).resolve()
    processed_dir = root / "dataset" / "processed"
    result = ScanImportResult(
        processed_dir=str(processed_dir),
        dry_run=dry_run,
    )

    if not processed_dir.is_dir():
        raise FileNotFoundError(f"找不到 processed 目录: {processed_dir}")

    name_to_category = {
        cat.name: cat
        for cat in GarbageCategory.objects.filter(is_active=True).select_related(
            "major_class"
        )
    }
    if not name_to_category:
        raise ValueError("数据库中无细分类，请先同步类别数据")

    splits = SPLITS if split == "all" else (split,)
    if split not in ("all", *SPLITS):
        raise ValueError(f"无效的 split: {split}")

    existing_paths = set(
        Sample.objects.filter(is_deleted=False).values_list("file_path", flat=True)
    )
    pending_paths: set[str] = set()
    to_create: list[Sample] = []
    unmapped_names: set[str] = set()
    per_split_limit = limit

    for split_name in splits:
        split_dir = processed_dir / split_name
        if not split_dir.is_dir():
            continue

        split_count = 0
        for class_dir in sorted(split_dir.iterdir()):
            if not class_dir.is_dir():
                continue

            category = _resolve_category(class_dir.name, name_to_category)
            if category is None:
                for image_path in class_dir.iterdir():
                    if (
                        image_path.is_file()
                        and image_path.suffix.lower() in IMAGE_EXTENSIONS
                    ):
                        result.skipped_unmapped += 1
                unmapped_names.add(class_dir.name)
                continue

            for image_path in sorted(class_dir.iterdir()):
                if not image_path.is_file():
                    continue
                if image_path.suffix.lower() not in IMAGE_EXTENSIONS:
                    continue

                result.scanned += 1
                rel_path = _posix_relative(root, image_path)
                if rel_path in existing_paths or rel_path in pending_paths:
                    result.skipped_existing += 1
                    continue

                pending_paths.add(rel_path)
                to_create.append(
                    Sample(
                        category=category,
                        file_path=rel_path,
                        split=split_name,
                        source=source,
                    )
                )
                split_count += 1
                if per_split_limit and split_count >= per_split_limit:
                    break

            if per_split_limit and split_count >= per_split_limit:
                break

    result.to_import = len(to_create)
    result.unmapped_folders = sorted(unmapped_names)

    if dry_run or not to_create:
        return result

    with transaction.atomic():
        Sample.objects.bulk_create(to_create, batch_size=1000)

    result.imported = len(to_create)
    return result
