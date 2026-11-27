from django.contrib import admin
from django.utils import timezone

from apps.reviews.models import Review


@admin.action(description="Approve selected reviews")
def approve_reviews(modeladmin, request, queryset):
    queryset.update(status=Review.Status.APPROVED, updated_at=timezone.now())


@admin.action(description="Hide selected reviews")
def hide_reviews(modeladmin, request, queryset):
    queryset.update(status=Review.Status.HIDDEN, updated_at=timezone.now())


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ("order", "customer_name", "rating", "status", "created_at")
    list_filter = ("status", "rating", "created_at")
    search_fields = ("order__order_number", "order__customer_name", "comment")
    readonly_fields = ("order", "rating", "comment", "created_at", "updated_at")
    actions = (approve_reviews, hide_reviews, "delete_selected")

    @admin.display(description="Customer")
    def customer_name(self, obj):
        return obj.order.customer_name

    def has_add_permission(self, request):
        return False
