"""统一 API 响应：{ code, message, data }。"""


def api_response(data=None, message="ok", code=0):
    return {"code": code, "message": message, "data": data}


def api_success(data=None, message="ok"):
    return api_response(data=data, message=message, code=0)


def api_error(message="error", code=1, data=None):
    return api_response(data=data, message=message, code=code)
