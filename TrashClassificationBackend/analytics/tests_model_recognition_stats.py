from datetime import timedelta
from unittest.mock import patch

from django.test import TestCase
from django.utils import timezone

from analytics.services.model_recognition_stats import (
    build_model_compare_hints,
    build_model_recognition_stats,
)
from analytics.services.model_snapshot import build_model_compare_snapshot
from garbage.models import GarbageCategory, GarbageMajorClass
from model_mgr.models import ModelVersion
from recognition.models import RecognitionRecord


class ModelRecognitionStatsTests(TestCase):
    def setUp(self):
        self.major = GarbageMajorClass.objects.create(code="recyclable", name="可回收垃圾")
        self.category_a = GarbageCategory.objects.create(
            major_class=self.major,
            code="plastic_bottle",
            name="塑料瓶",
        )
        self.category_b = GarbageCategory.objects.create(
            major_class=self.major,
            code="cardboard",
            name="纸箱",
        )
        self.model_a = ModelVersion.objects.create(
            name="hierarchical-mobilenet-v1",
            file_path="inference_service/algorithm/models",
        )
        self.model_b = ModelVersion.objects.create(
            name="hierarchical-mobilenet-v2",
            file_path="inference_service_v2/algorithm/models",
        )

    def _create_record(self, model, category, confidence=0.9, corrected=None):
        return RecognitionRecord.objects.create(
            image_path=f"uploads/{model.id}_{category.id}.jpg",
            predicted_category=category,
            major_class=category.major_class,
            confidence=confidence,
            model=model,
            corrected_category=corrected,
            corrected_major_class=corrected.major_class if corrected else None,
            corrected_at=timezone.now() if corrected else None,
        )

    def test_build_model_recognition_stats_empty(self):
        stats = build_model_recognition_stats(self.model_a.id)
        self.assertEqual(stats["total_recognitions"], 0)
        self.assertFalse(stats["has_history"])

    def test_build_model_recognition_stats_with_corrections(self):
        self._create_record(self.model_a, self.category_a, confidence=0.92)
        self._create_record(self.model_a, self.category_a, confidence=0.81)
        self._create_record(
            self.model_a,
            self.category_a,
            confidence=0.77,
            corrected=self.category_b,
        )

        stats = build_model_recognition_stats(self.model_a.id)
        self.assertEqual(stats["total_recognitions"], 3)
        self.assertTrue(stats["has_history"])
        self.assertEqual(stats["correction"]["corrected_count"], 1)
        self.assertAlmostEqual(stats["correction"]["correction_rate"], 1 / 3, places=4)
        self.assertEqual(len(stats["top_categories"]), 1)
        self.assertEqual(stats["top_categories"][0]["name"], "塑料瓶")

    def test_build_model_compare_hints_prefers_lower_correction_rate(self):
        stats_a = {
            "total_recognitions": 20,
            "has_history": True,
            "avg_confidence": 0.88,
            "correction": {"correction_rate": 0.05},
        }
        stats_b = {
            "total_recognitions": 18,
            "has_history": True,
            "avg_confidence": 0.91,
            "correction": {"correction_rate": 0.12},
        }
        hints = build_model_compare_hints(stats_a, stats_b)
        self.assertEqual(hints["primary_data_source"], "recognition_history")
        self.assertEqual(hints["better_correction_rate"], "model_a")
        self.assertEqual(hints["better_avg_confidence"], "model_b")

    def test_build_model_compare_snapshot_includes_recognition_history(self):
        self._create_record(self.model_a, self.category_a)
        self._create_record(self.model_b, self.category_b, confidence=0.95)

        snapshot = build_model_compare_snapshot(self.model_a.id, self.model_b.id)
        self.assertEqual(snapshot["meta"]["snapshot_type"], "model_compare")
        self.assertEqual(
            snapshot["model_a"]["recognition_history"]["total_recognitions"], 1
        )
        self.assertEqual(
            snapshot["model_b"]["recognition_history"]["total_recognitions"], 1
        )
        self.assertIn("computed_hints", snapshot)
        self.assertEqual(snapshot["computed_hints"]["primary_data_source"], "recognition_history")

    def test_build_model_recognition_stats_respects_date_filter(self):
        old_time = timezone.now() - timedelta(days=10)
        with patch("django.utils.timezone.now", return_value=old_time):
            self._create_record(self.model_a, self.category_a)
        self._create_record(self.model_a, self.category_b)

        recent_start = (timezone.now() - timedelta(days=1)).strftime("%Y-%m-%d")
        stats = build_model_recognition_stats(self.model_a.id, start=recent_start)
        self.assertEqual(stats["total_recognitions"], 1)
        self.assertEqual(stats["top_categories"][0]["name"], "纸箱")
