"""模型评估数据摘要，供 LLM 与统计快照使用。"""


def pick_evaluation(model):
    """优先取最新且含非空混淆矩阵的评估记录。"""
    if model is None:
        return None
    for candidate in model.evaluations.order_by("-evaluated_at"):
        cm = candidate.confusion_matrix or {}
        if cm.get("labels") and cm.get("matrix"):
            return candidate
    return model.evaluations.order_by("-evaluated_at").first()


def summarize_confusion_matrix(confusion_matrix: dict | None) -> dict | None:
    if not confusion_matrix:
        return None
    labels = confusion_matrix.get("labels") or []
    matrix = confusion_matrix.get("matrix") or []
    if not labels or not matrix:
        return None

    n = len(labels)
    per_class_accuracy = {}
    top_confusions = []

    for i in range(n):
        row = matrix[i] if i < len(matrix) else []
        row_sum = sum(row) if row else 0
        correct = row[i] if i < len(row) else 0
        per_class_accuracy[labels[i]] = (
            round(correct / row_sum, 4) if row_sum else 0.0
        )
        for j in range(min(n, len(row))):
            if i != j and row[j] > 0:
                top_confusions.append(
                    {
                        "true_label": labels[i],
                        "predicted_label": labels[j],
                        "count": int(row[j]),
                    }
                )

    top_confusions.sort(key=lambda item: -item["count"])

    return {
        "matrix_level": confusion_matrix.get("level", "unknown"),
        "n_classes": n,
        "labels": labels,
        "per_class_accuracy": per_class_accuracy,
        "top_confusions": top_confusions[:8],
    }


def summarize_report_json(report_json: dict | None) -> dict | None:
    if not report_json:
        return None

    summary = {
        "overall_accuracy": report_json.get("accuracy"),
        "has_level1_report": bool(report_json.get("level1_report")),
        "has_level2_summary": bool(report_json.get("level2_summary")),
    }

    per_class = report_json.get("per_class")
    if isinstance(per_class, list) and per_class:
        ranked = sorted(per_class, key=lambda row: row.get("accuracy", 0))
        summary["weakest_classes"] = [
            {
                "name": row.get("name"),
                "major_class": row.get("major_class"),
                "accuracy": row.get("accuracy"),
                "correct": row.get("correct"),
                "total": row.get("total"),
            }
            for row in ranked[:8]
        ]
        summary["strongest_classes"] = [
            {
                "name": row.get("name"),
                "major_class": row.get("major_class"),
                "accuracy": row.get("accuracy"),
                "correct": row.get("correct"),
                "total": row.get("total"),
            }
            for row in sorted(per_class, key=lambda row: -row.get("accuracy", 0))[:8]
        ]

    level2 = report_json.get("level2_summary")
    if isinstance(level2, dict):
        summary["level2_branch_accuracy"] = {
            name: block.get("accuracy")
            for name, block in level2.items()
            if isinstance(block, dict)
        }

    return summary
