from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    """管理端接口：要求用户 profile.role 为 admin 或 is_staff。"""

    message = "需要管理员权限"

    def has_permission(self, request, view):
        user = request.user
        if not user or not user.is_authenticated:
            return False
        if user.is_staff or user.is_superuser:
            return True
        profile = getattr(user, "profile", None)
        return profile is not None and profile.is_admin_role
