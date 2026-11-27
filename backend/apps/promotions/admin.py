from django.contrib import admin

from apps.promotions.models import Offer


@admin.register(Offer)
class OfferAdmin(admin.ModelAdmin):
    list_display = (
        "code",
        "name",
        "discount_type",
        "discount_value",
        "minimum_order_amount",
        "is_active",
        "used_count",
        "usage_limit",
        "expires_at",
    )
    list_filter = ("discount_type", "is_active")
    search_fields = ("code", "name")
    readonly_fields = ("used_count", "created_at", "updated_at")
