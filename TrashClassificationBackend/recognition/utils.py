import os
import uuid
from pathlib import Path

from django.conf import settings
from django.core.files.uploadedfile import UploadedFile

from common.views import error_response


def validate_image_file(upload: UploadedFile):
    ext = Path(upload.name).suffix.lower()
    if ext not in settings.ALLOWED_IMAGE_EXTENSIONS:
        return error_response(
            f"不支持的图片格式，允许: {', '.join(settings.ALLOWED_IMAGE_EXTENSIONS)}",
            code=400,
            status=400,
        )
    if upload.size > settings.MAX_UPLOAD_SIZE:
        return error_response(
            f"图片过大，最大 {settings.MAX_UPLOAD_SIZE // (1024 * 1024)}MB",
            code=400,
            status=400,
        )
    return None


def delete_record_image(image_path: str) -> None:
    """删除识别记录关联的上传图片（忽略不存在或删除失败）。"""
    if not image_path:
        return
    full_path = Path(settings.MEDIA_ROOT) / image_path
    try:
        full_path.unlink(missing_ok=True)
    except OSError:
        pass


def save_upload_image(upload: UploadedFile) -> str:
    ext = Path(upload.name).suffix.lower() or ".jpg"
    safe_name = f"{uuid.uuid4().hex}{ext}"
    relative = Path("recognitions") / safe_name
    absolute = Path(settings.MEDIA_ROOT) / relative
    absolute.parent.mkdir(parents=True, exist_ok=True)
    with absolute.open("wb") as dest:
        for chunk in upload.chunks():
            dest.write(chunk)
    return str(relative).replace("\\", "/")
