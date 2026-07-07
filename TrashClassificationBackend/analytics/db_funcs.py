"""MySQL 按本地时区截断日期，避免未导入 mysql.time_zone 时 CONVERT_TZ 返回 NULL。"""

from datetime import datetime
from zoneinfo import ZoneInfo

from django.conf import settings
from django.db.models import DateField, F
from django.db.models.expressions import Func


def project_utc_offset() -> str:
    """当前 TIME_ZONE 相对 UTC 的偏移，如 '+08:00'。"""
    offset = ZoneInfo(settings.TIME_ZONE).utcoffset(datetime(2026, 1, 1))
    if offset is None:
        return "+00:00"
    total_minutes = int(offset.total_seconds() // 60)
    sign = "+" if total_minutes >= 0 else "-"
    total_minutes = abs(total_minutes)
    hours, minutes = divmod(total_minutes, 60)
    return f"{sign}{hours:02d}:{minutes:02d}"


class MySQLDateAtOffset(Func):
    """按项目时区取 DATE（存储为 UTC 时使用偏移量 CONVERT_TZ）。"""

    output_field = DateField()

    def __init__(self, expression, *, offset: str | None = None, **extra):
        self.offset = offset or project_utc_offset()
        super().__init__(expression, **extra)

    def as_sql(self, compiler, connection):
        if connection.vendor != "mysql":
            raise NotImplementedError("仅 MySQL 环境需要此函数")
        expr_sql, params = compiler.compile(self.source_expressions[0])
        return (
            f"DATE(CONVERT_TZ({expr_sql}, '+00:00', %s))",
            [*params, self.offset],
        )


class MySQLWeekStartAtOffset(Func):
    """按项目时区取当周周一（与 Django TruncWeek + MySQL WEEKDAY 一致）。"""

    output_field = DateField()

    def __init__(self, expression, *, offset: str | None = None, **extra):
        self.offset = offset or project_utc_offset()
        super().__init__(expression, **extra)

    def as_sql(self, compiler, connection):
        if connection.vendor != "mysql":
            raise NotImplementedError("仅 MySQL 环境需要此函数")
        expr_sql, params = compiler.compile(self.source_expressions[0])
        local_date = f"DATE(CONVERT_TZ({expr_sql}, '+00:00', %s))"
        sql = (
            f"DATE_SUB({local_date}, INTERVAL WEEKDAY({local_date}) DAY)"
        )
        return sql, [*params, self.offset, self.offset]


def recognition_period_annotation(granularity: str):
    """识别趋势按日/周聚合用的 period 表达式。"""
    field = F("created_at")
    if granularity == "week":
        return MySQLWeekStartAtOffset(field)
    return MySQLDateAtOffset(field)
