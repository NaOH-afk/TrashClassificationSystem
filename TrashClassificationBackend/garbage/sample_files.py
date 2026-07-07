"""样本图片路径解析与访问 URL 生成。"""

from pathlib import Path
from urllib.parse import quote

from django.conf import settings


def resolve_sample_absolute_path(file_path: str) -> Path | None:
    """将 sample.file_path 解析为磁盘上的绝对路径；无法访问或不存在时返回 None。"""
    if not file_path:
        return None

    normalized = Path(file_path.replace("\\", "/").lstrip("/"))
    if ".." in normalized.parts:
        return None

    media_root = Path(settings.MEDIA_ROOT).resolve()
    dataset_root = Path(settings.DATASET_ROOT).resolve()

    candidates: list[tuple[Path, Path]] = []
    parts = normalized.parts
    if parts and parts[0] == "recognitions":
        candidates.append((media_root, media_root.joinpath(*parts)))
    elif parts and parts[0] == "dataset":
        # dataset/processed/... → media/dataset/processed/...
        candidates.append((dataset_root, dataset_root.joinpath(*parts[1:])))
    elif parts and parts[0] == "media" and len(parts) > 1:
        if parts[1] == "dataset":
            # media/dataset/processed/... → media/dataset/processed/...
            candidates.append((dataset_root, dataset_root.joinpath(*parts[2:])))
        elif parts[1] == "recognitions":
            candidates.append((media_root, media_root.joinpath(*parts[1:])))
    else:
        candidates.append((media_root, media_root / normalized))
        candidates.append((dataset_root, dataset_root / normalized))

    for root, full in candidates:
        try:
            resolved = full.resolve()
        except OSError:
            continue
        if not str(resolved).startswith(str(root)):
            continue
        if resolved.is_file():
            return resolved
    return None


def build_sample_image_url(file_path: str, request=None) -> str | None:
    """生成样本图片可访问 URL；文件不存在时返回 None。

    管理端样本列表/详情统一走 admin/samples/image/，便于前端用同一套带 JWT 的方式加载缩略图
    （含用户修正回流的 recognitions/ 与数据集 dataset/ 两类路径）。
    """
    if resolve_sample_absolute_path(file_path) is None:
        return None

    normalized = file_path.replace("\\", "/").lstrip("/")
    url = f"/api/v1/admin/samples/image/?path={quote(normalized, safe='')}"

    if request is not None:
        return request.build_absolute_uri(url)
    return url
