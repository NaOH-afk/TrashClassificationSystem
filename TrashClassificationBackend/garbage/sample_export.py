"""样本导出：图片 + labels.json 压缩包。"""

import io
import json
import zipfile
from datetime import datetime, timezone
from pathlib import Path

from django.db.models import Q, QuerySet

from garbage.models import Sample
from garbage.sample_files import resolve_sample_absolute_path

BACKFLOW_SOURCE = "recognition_correction"
MAX_EXPORT = 500
LABEL_FORMAT = "trash-classification-labels-v1"


def backflow_queryset(qs: QuerySet) -> QuerySet:
    return qs.filter(
        Q(source=BACKFLOW_SOURCE) | Q(file_path__startswith="recognitions/")
    )


def is_backflow_param(value: str | None) -> bool:
    return (value or "").lower() in ("1", "true", "yes")


def _unique_archive_name(used: set[str], sample_id: int, abs_path: Path) -> str:
    ext = abs_path.suffix.lower() or ".jpg"
    stem = abs_path.stem or str(sample_id)
    base = f"{sample_id}_{stem}{ext}"
    name = f"images/{base}"
    if name not in used:
        used.add(name)
        return name
    idx = 2
    while True:
        candidate = f"images/{sample_id}_{stem}_{idx}{ext}"
        if candidate not in used:
            used.add(candidate)
            return candidate
        idx += 1


def build_export_zip(samples) -> tuple[io.BytesIO, dict]:
    buffer = io.BytesIO()
    labels = []
    used_names: set[str] = set()
    skipped = 0

    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as zf:
        for sample in samples:
            abs_path = resolve_sample_absolute_path(sample.file_path)
            if abs_path is None:
                skipped += 1
                continue

            archive_name = _unique_archive_name(used_names, sample.id, abs_path)
            zf.write(abs_path, archive_name)

            category = sample.category
            major = category.major_class if category else None
            labels.append(
                {
                    "id": sample.id,
                    "file_name": archive_name,
                    "file_path": sample.file_path,
                    "category_id": category.id if category else None,
                    "category_name": category.name if category else "",
                    "category_code": category.code if category else "",
                    "major_class_name": major.name if major else "",
                    "major_class_code": major.code if major else "",
                    "split": sample.split,
                    "source": sample.source or "",
                    "quality_score": sample.quality_score,
                    "created_at": (
                        sample.created_at.isoformat() if sample.created_at else None
                    ),
                }
            )

        payload = {
            "format": LABEL_FORMAT,
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "count": len(labels),
            "skipped_missing_files": skipped,
            "labels": labels,
        }
        zf.writestr(
            "labels.json",
            json.dumps(payload, ensure_ascii=False, indent=2).encode("utf-8"),
        )

    buffer.seek(0)
    return buffer, {"exported": len(labels), "skipped": skipped}


def save_export_zip_to_dir(buffer: io.BytesIO, filename: str, export_dir: Path) -> Path:
    """将 zip 写入指定目录并返回绝对路径。"""
    export_dir.mkdir(parents=True, exist_ok=True)
    dest = (export_dir / filename).resolve()
    dest.write_bytes(buffer.getvalue())
    return dest
