"""基于 Ollama 的仪表盘与模型分析。"""

import json

from analytics.services.ai_response_normalize import (
    normalize_dashboard_analysis,
    normalize_model_analysis,
)
from analytics.services.model_snapshot import (
    build_llm_payload,
    build_model_compare_snapshot,
    build_model_snapshot,
)
from analytics.services.ai_model_config import get_analysis_client
from analytics.services.ollama_client import OllamaError
from analytics.services.stats_snapshot import build_dashboard_snapshot

DASHBOARD_SYSTEM_PROMPT = """你是垃圾分类管理后台的数据分析助手。你只能根据用户消息中的 JSON 分析，禁止编造未出现的类别、准确率或样本数。

【先读 computed_hints】
JSON 顶部的 computed_hints 是后端预计算事实，不得与其矛盾。例如 dataset_samples_met=true 时不得说样本库不足。

【数据含义】
- recognition：用户实际识别记录（线上使用量），不是模型离线测试集结果。
- dataset：样本库元数据（图片路径登记），不是识别次数。
- active_model：当前启用模型的离线评估摘要；若无 train/val/test_acc 或 has_evaluation=false，不得评价模型好坏。
- active_model.confusion_matrix_summary：离线大类混淆摘要，不能替代 recognition 统计。

【三个维度必须分开评分】
score 为 0-100，level 与 score 一致：0-39 low，40-69 medium，70-100 high。

1 reliability（可靠性）：仅看 recognition（识别总量、覆盖天数、分布是否偏斜）。
  - recognition.total<30 或 recognition.distinct_days<3 → 通常 low
  - 单一大类 recognition.class_distribution 占比>0.7 → 降分并说明偏斜

2 data_sufficiency（数据充分性）：仅看 dataset（样本库类别数、样本总量、split），勿用 recognition.total。
  - 以 dataset.requirements_hint（50 类、1000 样本）及 computed_hints.dataset_*_met 为准
  - computed_hints.dataset_samples_met=true → 不得写样本不足
  - computed_hints.dataset_categories_met=true → 不得写类别不足

3 interpretability（解释性）：recognition 的分布/趋势/Top 能否支撑可验证规律；仅 1 天有趋势 → 通常 low。勿把模型离线准确率写进此维度。

【模型表现（仅在 conclusions/recommendations 中必要时提及）】
只用 active_model 或 computed_hints.model_*；禁止用 recognition 推断模型准确率。有害垃圾离线准确率低时不得说表现好。

【输出要求】
- 只输出一个合法 JSON 对象，无 Markdown、无 、无前后缀文字。
- 每条 reasons 必须是非空字符串数组，引用具体字段，格式："recognition.total=25"。
- patterns 至少 1 条；correlations 可为空数组。
- conclusions 至少 2 条；recommendations 至少 2 条，须可执行。
- data_gaps 列出 null、缺失或无法使用的字段。

JSON 结构：
{
  "reliability": {
    "level": "low|medium|high",
    "score": 0,
    "summary": "一句话结论",
    "reasons": ["recognition.total=25"]
  },
  "data_sufficiency": {
    "level": "low|medium|high",
    "score": 0,
    "summary": "一句话结论",
    "reasons": ["dataset.sample_total=8015"]
  },
  "interpretability": {
    "level": "low|medium|high",
    "score": 0,
    "summary": "一句话结论",
    "reasons": []
  },
  "patterns": [
    {"title": "规律标题", "detail": "说明", "evidence_fields": ["recognition.top_categories"]}
  ],
  "correlations": [
    {"metrics": ["指标A", "指标B"], "detail": "说明", "evidence_fields": []}
  ],
  "data_gaps": [],
  "conclusions": ["总体结论1", "总体结论2"],
  "recommendations": ["建议1", "建议2"]
}"""

MODEL_SYSTEM_PROMPT = """你是垃圾分类分层模型的评估与对比助手。

【数据优先级】
1. 主要依据 recognition_history（线上历史识别记录）：total_recognitions、correction.correction_rate、correction.misclassification_rate、avg_confidence、top_categories、correction.correction_pairs、major_class_distribution。
2. 次要依据 evaluation 的 summary（离线测试集），仅作补充，不得用离线准确率替代线上效果结论。
3. 必须先读 computed_hints，不得与其矛盾。

【单模型 mode=single】
输出 JSON：
{
  "mode": "single",
  "model": {
    "model_id": 0,
    "name": "",
    "online_assessment": "基于 recognition_history 的一句话线上效果",
    "offline_assessment": "基于 evaluation 的一句话离线表现（若无则写未报告）",
    "suitable_for": ["适用场景"],
    "weak_at": ["薄弱点"]
  },
  "data_gaps": [],
  "conclusions": ["至少2条，引用 recognition_history 字段"],
  "recommendations": ["至少2条可执行建议"]
}

【双模型 mode=compare】
必须以两模型 recognition_history 对比线上分析效果；comparison 中至少包含：使用量、修正率、误分类率、平均置信度、典型修正对差异。
若某模型 total_recognitions=0，在 data_gaps 说明且不得编造线上优劣。
输出 JSON：
{
  "mode": "compare",
  "model_a": {"model_id": 0, "name": "", "online_summary": "", "strengths": [], "weaknesses": []},
  "model_b": {"model_id": 0, "name": "", "online_summary": "", "strengths": [], "weaknesses": []},
  "comparison": {
    "summary": "一句话总对比结论（偏线上）",
    "metrics": [
      {"metric": "correction_rate", "model_a": 0.0, "model_b": 0.0, "better": "model_a|model_b|tie|insufficient_data", "comment": ""}
    ],
    "best_for": {"model_a": [], "model_b": []}
  },
  "data_gaps": [],
  "conclusions": ["至少2条"],
  "recommendations": ["至少2条"]
}

只输出合法 JSON，无 Markdown。"""


def _compact_json(data) -> str:
    return json.dumps(data, ensure_ascii=False, separators=(",", ":"))


def analyze_dashboard(start=None, end=None):
    snapshot = build_dashboard_snapshot(start=start, end=end)
    llm_payload = build_llm_payload(snapshot)
    client = get_analysis_client()
    user_prompt = (
        "以下是管理端仪表盘统计 JSON。请先阅读 computed_hints，再按 system 规则分析；"
        "不得与 computed_hints 矛盾；conclusions 与 recommendations 各至少 2 条。\n"
        f"{_compact_json(llm_payload)}"
    )
    result = client.chat_json(DASHBOARD_SYSTEM_PROMPT, user_prompt)
    result["analysis"] = normalize_dashboard_analysis(result.get("analysis"))
    result["context_snapshot"] = snapshot
    result["api_used"] = result.get("api_used")
    return result


def analyze_models(model_id, compare_model_id=None, start=None, end=None):
    if compare_model_id:
        snapshot = build_model_compare_snapshot(
            model_id, compare_model_id, start=start, end=end
        )
    else:
        snapshot = build_model_snapshot(model_id, start=start, end=end)

    llm_payload = build_llm_payload(snapshot)
    client = get_analysis_client()
    mode = "compare" if compare_model_id else "single"
    user_prompt = (
        f"mode={mode}。请先阅读 computed_hints，再按 system 规则分析；"
        "双模型对比必须以 recognition_history 为主。\n"
        f"{_compact_json(llm_payload)}"
    )
    result = client.chat_json(MODEL_SYSTEM_PROMPT, user_prompt)
    result["analysis"] = normalize_model_analysis(result.get("analysis"), mode=mode)
    result["context_snapshot"] = snapshot
    result["api_used"] = result.get("api_used")
    return result


def get_ollama_status():
    from analytics.services.ai_model_config import (
        build_analysis_models_payload,
        get_active_model_id,
    )

    status = get_analysis_client().health_check()
    status["active_model_id"] = get_active_model_id()
    status["presets"] = build_analysis_models_payload()["presets"]
    return status
