"""从算法 dataset/processed 目录批量导入样本元数据。"""

from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from garbage.models import Sample
from garbage.sample_scan import scan_dataset_samples


class Command(BaseCommand):
    help = "扫描 media/dataset/processed，将图片路径写入 sample 表（仅存元数据，不复制文件）"

    def add_arguments(self, parser):
        parser.add_argument(
            "--media-root",
            type=str,
            default="",
            help="media 目录（默认使用 settings.MEDIA_ROOT），其下应有 dataset/processed",
        )
        parser.add_argument(
            "--source",
            type=str,
            default="algorithm_dataset",
            help="写入 sample.source 字段",
        )
        parser.add_argument(
            "--split",
            type=str,
            choices=["train", "val", "test", "all"],
            default="all",
            help="只导入指定划分，默认全部",
        )
        parser.add_argument(
            "--dry-run",
            action="store_true",
            help="只统计，不写入数据库",
        )
        parser.add_argument(
            "--limit",
            type=int,
            default=0,
            help="每个 split 最多导入条数（0 表示不限制，用于试跑）",
        )

    def handle(self, *args, **options):
        media_root = Path(options["media_root"] or settings.MEDIA_ROOT).resolve()
        try:
            result = scan_dataset_samples(
                split=options["split"],
                source=options["source"],
                dry_run=options["dry_run"],
                media_root=media_root,
                limit=options["limit"],
            )
        except (FileNotFoundError, ValueError) as exc:
            self.stderr.write(self.style.ERROR(str(exc)))
            return

        self.stdout.write(
            f"扫描图片: {result.scanned}，待新增: {result.to_import}，"
            f"已存在跳过: {result.skipped_existing}，无匹配类别跳过: {result.skipped_unmapped}"
        )
        if result.unmapped_folders:
            names = result.unmapped_folders[:10]
            suffix = " ..." if len(result.unmapped_folders) > 10 else ""
            self.stdout.write(
                self.style.WARNING(
                    "未匹配到细分类的文件夹: " + "、".join(names) + suffix
                )
            )

        if options["dry_run"]:
            self.stdout.write(self.style.SUCCESS("预览完成（未写入数据库）"))
            return

        if result.imported == 0:
            self.stdout.write(self.style.WARNING("没有可导入的新样本"))
            return

        self.stdout.write(
            self.style.SUCCESS(
                f"导入完成：新增 {result.imported} 条，"
                f"当前有效样本总数 {Sample.objects.filter(is_deleted=False).count()}"
            )
        )
