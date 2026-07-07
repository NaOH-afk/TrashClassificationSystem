from django.db.models import Q
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.views import APIView
from rest_framework.viewsets import ModelViewSet

from common.pagination import StandardPagination
from common.permissions import IsAdminRole
from common.views import error_response, success_response
from garbage.models import GarbageCategory, GarbageMajorClass
from garbage.serializers import (
    GarbageCategorySerializer,
    GarbageMajorClassSerializer,
)


class CategoryListView(APIView):
    """GET /api/v1/categories/  ?major_class_id= &is_active=true"""

    permission_classes = [AllowAny]

    def get(self, request):
        qs = GarbageCategory.objects.select_related("major_class").filter(
            is_active=True
        )
        major_id = request.query_params.get("major_class_id")
        if major_id:
            qs = qs.filter(major_class_id=major_id)
        if request.query_params.get("is_active", "").lower() == "false":
            qs = GarbageCategory.objects.select_related("major_class").all()
            if major_id:
                qs = qs.filter(major_class_id=major_id)
        serializer = GarbageCategorySerializer(qs, many=True)
        return success_response(serializer.data)


class CategorySearchView(APIView):
    """GET /api/v1/categories/search/?q=塑料瓶"""

    permission_classes = [AllowAny]

    def get(self, request):
        q = request.query_params.get("q", "").strip()
        if not q:
            return error_response("请提供查询参数 q", code=400, status=400)
        qs = (
            GarbageCategory.objects.select_related("major_class")
            .filter(is_active=True)
            .filter(Q(name__icontains=q) | Q(code__icontains=q))
        )[:50]
        return success_response(GarbageCategorySerializer(qs, many=True).data)


class AdminMajorClassViewSet(ModelViewSet):
    queryset = GarbageMajorClass.objects.all()
    serializer_class = GarbageMajorClassSerializer
    permission_classes = [IsAdminRole]
    pagination_class = StandardPagination

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        if isinstance(response.data, dict) and "code" in response.data:
            return response
        return success_response(response.data)

    def retrieve(self, request, *args, **kwargs):
        return success_response(
            self.get_serializer(self.get_object()).data
        )

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return success_response(
            serializer.data, message="创建成功", status=status.HTTP_201_CREATED
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return success_response(serializer.data, message="更新成功")

    def destroy(self, request, *args, **kwargs):
        self.get_object().delete()
        return success_response(message="删除成功")


class AdminCategoryViewSet(ModelViewSet):
    queryset = GarbageCategory.objects.select_related("major_class").all()
    serializer_class = GarbageCategorySerializer
    permission_classes = [IsAdminRole]
    pagination_class = StandardPagination

    def list(self, request, *args, **kwargs):
        qs = self.get_queryset()
        major_id = request.query_params.get("major_class_id")
        if major_id:
            qs = qs.filter(major_class_id=major_id)
        is_active = request.query_params.get("is_active")
        if is_active is not None:
            qs = qs.filter(is_active=is_active.lower() == "true")
        page = self.paginate_queryset(qs)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)
        return success_response(self.get_serializer(qs, many=True).data)

    def retrieve(self, request, *args, **kwargs):
        return success_response(
            self.get_serializer(self.get_object()).data
        )

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return success_response(
            serializer.data, message="创建成功", status=status.HTTP_201_CREATED
        )

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop("partial", False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return success_response(serializer.data, message="更新成功")

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.is_active = False
        instance.save(update_fields=["is_active"])
        return success_response(message="已软删除（is_active=false）")
