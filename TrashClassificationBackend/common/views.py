from rest_framework.response import Response
from rest_framework.views import APIView

from common.response import api_error, api_success


def success_response(data=None, message="ok", status=200):
    return Response(api_success(data=data, message=message), status=status)


def error_response(message="error", code=400, status=400, data=None):
    return Response(api_error(message=message, code=code, data=data), status=status)


class HealthView(APIView):
    authentication_classes = []
    permission_classes = []

    def get(self, request):
        return success_response(
            {
                "service": "trash-classification-api",
                "status": "up",
            }
        )
