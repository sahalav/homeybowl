from django.contrib import admin

from apps.catalog.models import Category, Product


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "is_active", "display_order", "updated_at")
    list_filter = ("is_active",)
    search_fields = ("name", "slug")
    prepopulated_fields = {"slug": ("name",)}


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = (
        "name",
        "category",
        "price",
        "is_available",
        "is_active",
        "updated_at",
    )
    list_filter = ("category", "is_available", "is_active", "is_veg", "is_popular")
    search_fields = ("name", "description", "slug")
    prepopulated_fields = {"slug": ("name",)}

    def delete_queryset(self, request, queryset):
        for product in queryset.iterator():
            product.delete()
