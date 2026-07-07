from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

from analytics.services.ai_analysis import (
    analyze_dashboard,
    analyze_models,
    get_ollama_status,
)
from analytics.services.ai_model_config import (
    build_analysis_models_payload,
    get_active_model_id,
    set_active_model_id,
)
from analytics.services.ollama_client import OllamaError
from common.permissions import IsAdminRole
from common.views import error_response, success_response


class AdminAIStatsBaseView(APIView):
    permission_classes = [IsAuthenticated, IsAdminRole]


class DashboardAIInsightsView(AdminAIStatsBaseView):
    """
    POST /api/v1/stats/ai-insights/
    基于 Ollama(deepseek-r1) 分析仪表盘卡片与图表数据。

    Body（均可选）:
    { "start": "2026-05-01", "end": "2026-05-31" }
    也可使用 query: ?start=&end=
    """

    def post(self, request):
        start = request.data.get("start") or request.query_params.get("start")
        end = request.data.get("end") or request.query_params.get("end")
        try:
            result = analyze_dashboard(start=start, end=end)
        except OllamaError as exc:
            return error_response(str(exc), code=503, status=503)

        return success_response(
            {
                "analysis": result["analysis"],
                "model_used": result["model"],
                "active_model_id": get_active_model_id(),
                "api_used": result.get("api_used"),
                "context_snapshot": result["context_snapshot"],
            },
            message="分析完成",
        )


class AnalysisModelListView(AdminAIStatsBaseView):
    """GET /api/v1/admin/ai/analysis-models/ 可选分析模型与当前选中。"""

    def get(self, request):
        return success_response(build_analysis_models_payload())


class AnalysisModelSwitchView(AdminAIStatsBaseView):
    """
    POST /api/v1/admin/ai/analysis-models/switch/
    Body: { "model_id": "qwen" }  或  { "model_id": "deepseek" }
    """

    def post(self, request):
        model_id = request.data.get("model_id")
        if not model_id:
            return error_response("请提供 model_id", code=400, status=400)

        try:
            preset = set_active_model_id(str(model_id).strip())
        except ValueError as exc:
            return error_response(str(exc), code=400, status=400)

        return success_response(
            {
                "active_model_id": preset["id"],
                "model": preset["model"],
                "label": preset.get("label"),
                "presets": build_analysis_models_payload()["presets"],
            },
            message=f"已切换为 {preset.get('label', preset['id'])}",
        )


class ModelAIInsightsView(AdminAIStatsBaseView):
    """
    POST /api/v1/admin/ai/model-insights/
    单模型适用性分析，或两模型对比（以历史识别记录为主）。

    Body:
    { "model_id": 1 }
    或
    { "model_id": 1, "compare_model_id": 2, "start": "2026-05-01", "end": "2026-05-31" }
    """

    def post(self, request):
        model_id = request.data.get("model_id")
        compare_model_id = request.data.get("compare_model_id")
        start = request.data.get("start") or request.query_params.get("start")
        end = request.data.get("end") or request.query_params.get("end")

        if not model_id:
            return error_response("请提供 model_id", code=400, status=400)

        try:
            model_id = int(model_id)
            compare_model_id = (
                int(compare_model_id) if compare_model_id is not None else None
            )
        except (TypeError, ValueError):
            return error_response("model_id 必须为整数", code=400, status=400)

        if compare_model_id is not None and compare_model_id == model_id:
            return error_response(
                "compare_model_id 不能与 model_id 相同", code=400, status=400
            )

        try:
            result = analyze_models(
                model_id,
                compare_model_id,
                start=start,
                end=end,
            )
        except ValueError as exc:
            return error_response(str(exc), code=400, status=400)
        except OllamaError as exc:
            return error_response(str(exc), code=503, status=503)

        mode = "compare" if compare_model_id else "single"
        return success_response(
            {
                "mode": mode,
                "analysis": result["analysis"],
                "model_used": result["model"],
                "active_model_id": get_active_model_id(),
                "api_used": result.get("api_used"),
                "context_snapshot": result["context_snapshot"],
            },
            message="分析完成",
        )


class OllamaStatusView(AdminAIStatsBaseView):
    """GET /api/v1/admin/ai/status/ 检查 Ollama 是否可用。"""

    def get(self, request):
        return success_response(get_ollama_status())
