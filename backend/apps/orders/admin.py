from decimal import Decimal

from django.contrib import admin
from django.db.models import (
    Count,
    DecimalField,
    F,
    OuterRef,
    Q,
    Subquery,
    Sum,
    Value,
    Window,
)
from django.db.models.functions import Coalesce
from django.db.models.functions.window import RowNumber
from django.utils import timezone
from django.utils.html import format_html, format_html_join

from apps.orders.customer_queries import customer_phone_key
from apps.orders.models import Customer, Order, OrderItem


@admin.register(Customer)
class CustomerAdmin(admin.ModelAdmin):
    list_display = (
        "customer_name",
        "customer_phone",
        "customer_email_display",
        "total_orders",
        "total_spending",
        "created_at",
    )
    list_display_links = ("customer_name",)
    search_fields = ("customer_name",)
    ordering = ("-created_at", "-pk")
    fields = (
        "customer_name",
        "customer_phone",
        "customer_email_display",
        "total_orders",
        "total_spending",
        "order_history",
    )
    readonly_fields = fields
    actions = None

    def get_queryset(self, request):
        queryset = super().get_queryset(request)
        customer_orders = Order.objects.annotate(
            customer_key=customer_phone_key()
        ).filter(customer_key=OuterRef("customer_key"))
        order_count = (
            customer_orders.order_by()
            .values("customer_key")
            .annotate(value=Count("pk"))
            .values("value")[:1]
        )
        total_spending = (
            customer_orders.order_by()
            .values("customer_key")
            .annotate(
                value=Sum(
                    "total_amount",
                    filter=~Q(status=Order.Status.CANCELLED),
                    output_field=DecimalField(max_digits=12, decimal_places=2),
                )
            )
            .values("value")[:1]
        )
        latest_email = (
            customer_orders.exclude(customer_email="")
            .order_by("-created_at", "-pk")
            .values("customer_email")[:1]
        )
        return (
            queryset.annotate(
                customer_key=customer_phone_key(),
                customer_row=Window(
                    expression=RowNumber(),
                    partition_by=[F("customer_key")],
                    order_by=(F("created_at").desc(), F("pk").desc()),
                ),
                customer_order_count=Subquery(order_count),
                customer_total_spending=Coalesce(
                    Subquery(total_spending),
                    Value(Decimal("0.00")),
                    output_field=DecimalField(
                        max_digits=12,
                        decimal_places=2,
                    ),
                ),
                latest_customer_email=Coalesce(
                    Subquery(latest_email),
                    Value(""),
                ),
            )
            .filter(customer_row=1)
            .prefetch_related("items")
        )

    def get_search_results(self, request, queryset, search_term):
        if not search_term:
            return queryset, False

        matches = Q(customer_name__icontains=search_term) | Q(
            customer_phone__icontains=search_term
        ) | Q(customer_email__icontains=search_term)
        digits = "".join(character for character in search_term if character.isdigit())
        if digits:
            matches |= Q(customer_key__icontains=digits)
        matching_keys = (
            Order.objects.annotate(customer_key=customer_phone_key())
            .filter(matches)
            .values("customer_key")
            .distinct()
        )
        return queryset.filter(customer_key__in=matching_keys), False

    @admin.display(description="Email")
    def customer_email_display(self, obj):
        return obj.latest_customer_email or "—"

    @admin.display(description="Total orders", ordering="customer_order_count")
    def total_orders(self, obj):
        return obj.customer_order_count

    @admin.display(
        description="Total spending",
        ordering="customer_total_spending",
    )
    def total_spending(self, obj):
        return obj.customer_total_spending

    @admin.display(description="Order history")
    def order_history(self, obj):
        orders = (
            Order.objects.annotate(customer_key=customer_phone_key())
            .filter(customer_key=obj.customer_key)
            .prefetch_related("items")
            .order_by("-created_at", "-pk")
        )
        return format_html(
            "<ol>{}</ol>",
            format_html_join(
                "",
                "<li><strong>{}</strong> · {} · {} · ₹{}<ul>{}</ul></li>",
                (
                    (
                        order.order_number,
                        timezone.localtime(order.created_at).strftime(
                            "%d %b %Y, %H:%M"
                        ),
                        order.get_status_display(),
                        order.total_amount,
                        format_html_join(
                            "",
                            "<li>{} × {}</li>",
                            (
                                (item.product_name, item.quantity)
                                for item in order.items.all()
                            ),
                        ),
                    )
                    for order in orders
                ),
            ),
        )

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = (
        "order_number",
        "customer_name",
        "customer_phone",
        "order_type",
        "status",
        "payment_status",
        "total_amount",
        "created_at",
    )
    list_filter = (
        "status",
        "order_type",
        "payment_status",
        "payment_method",
        "created_at",
    )
    search_fields = (
        "order_number",
        "customer_name",
        "customer_phone",
        "items__product_name",
    )
    date_hierarchy = "created_at"


@admin.register(OrderItem)
class OrderItemAdmin(admin.ModelAdmin):
    list_display = ("order", "product_name", "quantity", "unit_price", "subtotal")
    list_filter = ("order__status", "product")
    search_fields = ("product_name", "order__order_number", "order__customer_name")
    list_select_related = ("order", "product")
