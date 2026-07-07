"""识别记录修正权限与查询辅助。"""

from recognition.models import RecognitionRecord


def user_is_admin(user) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user.is_staff or user.is_superuser:
        return True
    profile = getattr(user, "profile", None)
    return profile is not None and profile.is_admin_role


def can_correct_record(user, record: RecognitionRecord) -> bool:
    if not user or not user.is_authenticated:
        return False
    if user_is_admin(user):
        return True
    return record.user_id is not None and record.user_id == user.id


def get_record_for_correction(pk: int) -> RecognitionRecord:
    return RecognitionRecord.objects.select_related(
        "predicted_category",
        "major_class",
        "corrected_category",
        "corrected_major_class",
        "corrected_by",
        "model",
        "user",
    ).get(pk=pk)
