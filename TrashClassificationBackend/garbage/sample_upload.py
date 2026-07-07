"""手动上传样本图片到 dataset/processed 并登记元数据。"""

import re
import uuid
from pathlib import Path

from django.conf import settings
from django.core.files.uploadedfile import UploadedFile
from django.db import transaction

from garbage.models import GarbageCategory, Sample
from recognition.utils import validate_image_file

SPLITS = frozenset({"train", "val", "test"})
MANUAL_UPLOAD_SOURCE = "manual_upload"


def _safe_folder_name(name: str) -> str:
    cleaned = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", (name or "").strip())
    return cleaned or "unknown"


def build_dataset_target_dir(split: str, category_name: str) -> Path:
    media_root = Path(settings.MEDIA_ROOT).resolve()
    return media_root / "dataset" / "processed" / split / _safe_folder_name(category_name)


def save_dataset_sample_image(
    upload: UploadedFile,
    *,
    category: GarbageCategory,
    split: str,
) -> tuple[str, Path]:
    """保存图片到 media/dataset/processed/{split}/{类别名}/，返回逻辑 file_path。"""
    ext = Path(upload.name).suffix.lower() or ".jpg"
    if ext == ".jpeg":
        ext = ".jpg"

    target_dir = build_dataset_target_dir(split, category.name)
    target_dir.mkdir(parents=True, exist_ok=True)

    filename = f"upload_{uuid.uuid4().hex}{ext}"
    absolute = target_dir / filename
    while absolute.exists():
        filename = f"upload_{uuid.uuid4().hex}{ext}"
        absolute = target_dir / filename

    with absolute.open("wb") as dest:
        for chunk in upload.chunks():
            dest.write(chunk)

    media_root = Path(settings.MEDIA_ROOT).resolve()
    rel_path = absolute.relative_to(media_root).as_posix()
    return rel_path, absolute


@transaction.atomic
def upload_dataset_samples(
    uploads: list[UploadedFile],
    *,
    category_id: int,
    split: str,
) -> dict:
    if split not in SPLITS:
        raise ValueError(f"无效的 split: {split}，允许 train / val / test")

    if not uploads:
        raise ValueError("请上传至少一张图片")

    category = GarbageCategory.objects.filter(id=category_id, is_active=True).first()
    if category is None:
        raise ValueError("无效的 category_id")

    created: list[Sample] = []
    skipped = 0

    for upload in uploads:
        validation_error = validate_image_file(upload)
        if validation_error:
            message = validation_error.data.get("message", "图片校验失败")
            raise ValueError(message)

        rel_path, _ = save_dataset_sample_image(
            upload,
            category=category,
            split=split,
        )

        if Sample.objects.filter(file_path=rel_path, is_deleted=False).exists():
            skipped += 1
            continue

        created.append(
            Sample(
                category=category,
                file_path=rel_path,
                split=split,
                source=MANUAL_UPLOAD_SOURCE,
            )
        )

    if created:
        Sample.objects.bulk_create(created, batch_size=200)

    target_dir = build_dataset_target_dir(split, category.name)
    return {
        "imported": len(created),
        "skipped": skipped,
        "total_submitted": len(uploads),
        "target_dir": str(target_dir),
        "category_name": category.name,
        "split": split,
    }
