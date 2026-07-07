from rest_framework.pagination import PageNumberPagination
from rest_framework.response import Response

from common.response import api_success


class StandardPagination(PageNumberPagination):
    page_query_param = "page"
    page_size_query_param = "page_size"
    max_page_size = 100
    page_size = 20

    def get_paginated_response(self, data):
        return Response(
            api_success(
                {
                    "count": self.page.paginator.count,
                    "next": self.get_next_link(),
                    "previous": self.get_previous_link(),
                    "page": self.page.number,
                    "page_size": self.get_page_size(self.request),
                    "results": data,
                }
            )
        )
