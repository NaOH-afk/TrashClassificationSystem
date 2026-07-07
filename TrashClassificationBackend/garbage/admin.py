from django.contrib import admin

from garbage.models import GarbageCategory, GarbageMajorClass, Sample


@admin.register(GarbageMajorClass)
class GarbageMajorClassAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "code")
    search_fields = ("name", "code")


@admin.register(GarbageCategory)
class GarbageCategoryAdmin(admin.ModelAdmin):
    list_display = ("id", "name", "code", "major_class", "is_active")
    list_filter = ("major_class", "is_active")
    search_fields = ("name", "code")


@admin.register(Sample)
class SampleAdmin(admin.ModelAdmin):
    list_display = ("id", "category", "split", "source", "is_deleted", "created_at")
    list_filter = ("split", "is_deleted", "category__major_class")
    search_fields = ("file_path", "source")
