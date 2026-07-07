"""规范化 LLM 返回结构，避免前端渲染异常。"""


def _ensure_str_list(value) -> list[str]:
    if value is None:
        return []
    if isinstance(value, str):
        text = value.strip()
        return [text] if text else []
    if isinstance(value, list):
        items = []
        for item in value:
            if item is None:
                continue
            if isinstance(item, str):
                text = item.strip()
                if text:
                    items.append(text)
            elif isinstance(item, dict):
                text = (
                    item.get("detail")
                    or item.get("title")
                    or item.get("reason")
                    or item.get("point")
                )
                if text:
                    items.append(str(text).strip())
            else:
                text = str(item).strip()
                if text:
                    items.append(text)
        return items
    return []


def _normalize_dimension(block):
    if not isinstance(block, dict):
        return {
            "level": "medium",
            "score": 50,
            "summary": "模型未返回有效维度结论",
            "reasons": [],
        }
    reasons = _ensure_str_list(block.get("reasons"))
    return {
        "level": block.get("level") or "medium",
        "score": block.get("score"),
        "summary": block.get("summary") or "",
        "reasons": reasons,
    }


def _normalize_patterns(patterns):
    if not isinstance(patterns, list):
        return []
    result = []
    for item in patterns:
        if isinstance(item, str) and item.strip():
            result.append({"title": "规律", "detail": item.strip(), "evidence_fields": []})
        elif isinstance(item, dict):
            title = item.get("title") or "规律"
            detail = item.get("detail") or ""
            if detail:
                result.append(
                    {
                        "title": title,
                        "detail": detail,
                        "evidence_fields": item.get("evidence_fields") or [],
                    }
                )
    return result


def _normalize_correlations(correlations):
    if not isinstance(correlations, list):
        return []
    result = []
    for item in correlations:
        if isinstance(item, dict) and item.get("detail"):
            metrics = item.get("metrics")
            if not isinstance(metrics, list):
                metrics = [str(metrics)] if metrics else []
            result.append(
                {
                    "metrics": metrics,
                    "detail": str(item.get("detail")),
                    "evidence_fields": item.get("evidence_fields") or [],
                }
            )
    return result


def _ensure_dict(value) -> dict:
    return value if isinstance(value, dict) else {}


def _ensure_dict_list(value) -> list[dict]:
    if not isinstance(value, list):
        return []
    return [item for item in value if isinstance(item, dict)]


def normalize_model_analysis(analysis, mode: str = "single"):
    if not isinstance(analysis, dict):
        return {
            "parse_error": True,
            "summary_text": str(analysis),
            "mode": mode,
            "data_gaps": [],
            "conclusions": [],
            "recommendations": [],
        }

    if analysis.get("parse_error"):
        return analysis

    normalized = {
        **analysis,
        "mode": analysis.get("mode") or mode,
        "data_gaps": _ensure_str_list(analysis.get("data_gaps")),
        "conclusions": _ensure_str_list(analysis.get("conclusions")),
        "recommendations": _ensure_str_list(analysis.get("recommendations")),
    }

    if mode == "compare":
        for key in ("model_a", "model_b"):
            block = _ensure_dict(analysis.get(key))
            normalized[key] = {
                **block,
                "strengths": _ensure_str_list(block.get("strengths")),
                "weaknesses": _ensure_str_list(block.get("weaknesses")),
            }
        comparison = _ensure_dict(analysis.get("comparison"))
        best_for = _ensure_dict(comparison.get("best_for"))
        normalized["comparison"] = {
            **comparison,
            "metrics": _ensure_dict_list(comparison.get("metrics")),
            "best_for": {
                "model_a": _ensure_str_list(best_for.get("model_a")),
                "model_b": _ensure_str_list(best_for.get("model_b")),
            },
        }
    else:
        model_block = _ensure_dict(analysis.get("model"))
        normalized["model"] = {
            **model_block,
            "suitable_for": _ensure_str_list(model_block.get("suitable_for")),
            "weak_at": _ensure_str_list(model_block.get("weak_at")),
        }

    return normalized


def normalize_dashboard_analysis(analysis):
    if not isinstance(analysis, dict):
        return {
            "parse_error": True,
            "summary_text": str(analysis),
            "reliability": _normalize_dimension(None),
            "data_sufficiency": _normalize_dimension(None),
            "interpretability": _normalize_dimension(None),
            "patterns": [],
            "correlations": [],
            "data_gaps": [],
            "conclusions": [],
            "recommendations": [],
        }

    if analysis.get("parse_error"):
        return analysis

    return {
        **analysis,
        "reliability": _normalize_dimension(analysis.get("reliability")),
        "data_sufficiency": _normalize_dimension(analysis.get("data_sufficiency")),
        "interpretability": _normalize_dimension(analysis.get("interpretability")),
        "patterns": _normalize_patterns(analysis.get("patterns")),
        "correlations": _normalize_correlations(analysis.get("correlations")),
        "data_gaps": _ensure_str_list(analysis.get("data_gaps")),
        "conclusions": _ensure_str_list(analysis.get("conclusions")),
        "recommendations": _ensure_str_list(analysis.get("recommendations")),
    }
