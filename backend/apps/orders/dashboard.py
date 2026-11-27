from decimal import Decimal

from django.db.models import Count, DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import Capability, HasRoleCapability
from apps.orders.models import Order


class DashboardRecentOrderSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(
        source="get_status_display",
        read_only=True,
    )

    class Meta:
        model = Order
        fields = (
            "id",
            "customer_name",
            "order_number",
            "created_at",
            "total_amount",
            "status",
            "status_display",
        )


class DashboardSerializer(serializers.Serializer):
    total_orders = serializers.IntegerField()
    today_orders = serializers.IntegerField()
    total_revenue = serializers.DecimalField(max_digits=20, decimal_places=2)
    today_revenue = serializers.DecimalField(max_digits=20, decimal_places=2)
    pending_orders = serializers.IntegerField()
    confirmed_orders = serializers.IntegerField()
    preparing_orders = serializers.IntegerField()
    delivered_orders = serializers.IntegerField()
    cancelled_orders = serializers.IntegerField()
    recent_orders = DashboardRecentOrderSerializer(many=True)


class DashboardView(APIView):
    permission_classes = (HasRoleCapability,)
    required_capability = Capability.REPORTS_VIEW

    def get(self, request):
        today = timezone.localdate()
        today_orders = Q(created_at__date=today)
        not_cancelled = ~Q(status=Order.Status.CANCELLED)
        metrics = Order.objects.aggregate(
            total_orders=Count("pk"),
            today_orders=Count("pk", filter=today_orders),
            total_revenue=Coalesce(
                Sum(
                    "total_amount",
                    filter=not_cancelled,
                    output_field=DecimalField(
                        max_digits=20,
                        decimal_places=2,
                    ),
                ),
                Value(Decimal("0.00")),
                output_field=DecimalField(max_digits=20, decimal_places=2),
            ),
            today_revenue=Coalesce(
                Sum(
                    "total_amount",
                    filter=today_orders & not_cancelled,
                    output_field=DecimalField(
                        max_digits=20,
                        decimal_places=2,
                    ),
                ),
                Value(Decimal("0.00")),
                output_field=DecimalField(max_digits=20, decimal_places=2),
            ),
            pending_orders=Count("pk", filter=Q(status=Order.Status.NEW)),
            confirmed_orders=Count(
                "pk",
                filter=Q(status=Order.Status.CONFIRMED),
            ),
            preparing_orders=Count(
                "pk",
                filter=Q(status=Order.Status.PREPARING),
            ),
            delivered_orders=Count(
                "pk",
                filter=Q(status=Order.Status.DELIVERED),
            ),
            cancelled_orders=Count(
                "pk",
                filter=Q(status=Order.Status.CANCELLED),
            ),
        )
        data = {
            **metrics,
            "recent_orders": Order.objects.order_by(
                "-created_at",
                "-pk",
            )[:10],
        }
        return Response(DashboardSerializer(data).data)
