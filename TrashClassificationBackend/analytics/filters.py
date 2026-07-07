from datetime import datetime

from django.db import connection
from django.db.models import F

from analytics.db_funcs import MySQLDateAtOffset


def apply_recognition_date_filter(queryset, start=None, end=None):
    """按 start、end（YYYY-MM-DD，项目本地时区）过滤识别记录。"""
    if not start and not end:
        return queryset

    start_date = _parse_date(start) if start else None
    end_date = _parse_date(end) if end else None

    if connection.vendor == "mysql":
        queryset = queryset.annotate(
            _local_created_date=MySQLDateAtOffset(F("created_at"))
        )
        if start_date:
            queryset = queryset.filter(_local_created_date__gte=start_date)
        if end_date:
            queryset = queryset.filter(_local_created_date__lte=end_date)
        return queryset

    if start_date:
        queryset = queryset.filter(created_at__date__gte=start_date)
    if end_date:
        queryset = queryset.filter(created_at__date__lte=end_date)
    return queryset


def filter_recognition_queryset(queryset, request):
    """按 query 参数 start、end（YYYY-MM-DD）过滤识别记录。"""
    return apply_recognition_date_filter(
        queryset,
        start=request.query_params.get("start"),
        end=request.query_params.get("end"),
    )


def _parse_date(value):
    if isinstance(value, datetime):
        return value.date()
    return datetime.strptime(value, "%Y-%m-%d").date()
