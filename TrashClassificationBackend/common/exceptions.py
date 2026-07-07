from rest_framework.views import exception_handler

from common.response import api_error


def _extract_message(data):
    if isinstance(data, dict):
        if "detail" in data:
            return str(data["detail"])
        for value in data.values():
            if isinstance(value, list) and value:
                return str(value[0])
            return str(value)
    if isinstance(data, list) and data:
        return str(data[0])
    return "请求处理失败"


def custom_exception_handler(exc, context):
    """将 DRF 异常转为统一 { code, message, data } 结构。"""
    response = exception_handler(exc, context)
    if response is None:
        return response

    message = _extract_message(response.data)
    response.data = api_error(
        message=message,
        code=response.status_code,
        data=response.data if isinstance(response.data, dict) else None,
    )
    return response
