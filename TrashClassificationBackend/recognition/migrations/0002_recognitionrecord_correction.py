# Generated manually for correction fields

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("garbage", "0001_initial"),
        ("recognition", "0001_initial"),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name="recognitionrecord",
            name="corrected_category",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="corrected_recognition_records",
                to="garbage.garbagecategory",
                verbose_name="修正后细分类",
            ),
        ),
        migrations.AddField(
            model_name="recognitionrecord",
            name="corrected_major_class",
            field=models.ForeignKey(
                blank=True,
                help_text="冗余字段，便于统计",
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="corrected_recognition_records",
                to="garbage.garbagemajorclass",
                verbose_name="修正后大类",
            ),
        ),
        migrations.AddField(
            model_name="recognitionrecord",
            name="corrected_at",
            field=models.DateTimeField(blank=True, null=True, verbose_name="修正时间"),
        ),
        migrations.AddField(
            model_name="recognitionrecord",
            name="corrected_by",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name="recognition_corrections",
                to=settings.AUTH_USER_MODEL,
                verbose_name="修正人",
            ),
        ),
        migrations.AddIndex(
            model_name="recognitionrecord",
            index=models.Index(
                fields=["corrected_category"],
                name="recognition_correct_6a1f2d_idx",
            ),
        ),
    ]
