from django.core.management.base import BaseCommand

from garbage.models import GarbageCategory, GarbageMajorClass


class Command(BaseCommand):
    help = "初始化四大类、示例细分类与默认 Mock 模型版本"

    MAJOR_CLASSES = [
        ("可回收垃圾", "recyclable"),
        ("厨余垃圾", "kitchen"),
        ("有害垃圾", "hazardous"),
        ("其他垃圾", "other"),
    ]

    SAMPLE_CATEGORIES = [
        ("recyclable", "塑料瓶", "plastic_bottle", "废塑料容器", "清空后投入可回收物桶"),
        ("recyclable", "纸箱", "cardboard", "瓦楞纸箱", "压扁后投放"),
        ("kitchen", "果皮", "fruit_peel", "瓜果皮核", "沥干水分后投放"),
        ("hazardous", "电池", "battery", "废旧电池", "放入有害垃圾收集点"),
        ("hazardous", "灯泡", "bulb", "废旧灯管灯泡", "防止破碎，专用回收"),
        ("other", "烟头", "cigarette", "烟头烟蒂", "其他垃圾桶"),
    ]

    def handle(self, *args, **options):
        for name, code in self.MAJOR_CLASSES:
            GarbageMajorClass.objects.get_or_create(code=code, defaults={"name": name})

        for major_code, name, code, desc, tip in self.SAMPLE_CATEGORIES:
            major = GarbageMajorClass.objects.get(code=major_code)
            GarbageCategory.objects.get_or_create(
                code=code,
                defaults={
                    "major_class": major,
                    "name": name,
                    "description": desc,
                    "disposal_tip": tip,
                    "is_active": True,
                },
            )

        self.stdout.write(self.style.SUCCESS("四大类与示例细分类已就绪"))
        self.stdout.write(
            "提示: 运行 python manage.py register_inference_models 注册 Stub 推理模型"
        )
