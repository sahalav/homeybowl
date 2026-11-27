import calendar
from datetime import datetime, time, timedelta
from decimal import Decimal

from django.db.models import Count, DecimalField, Max, Q, Sum, Value
from django.db.models.functions import Coalesce, TruncDate
from django.utils import timezone
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import Capability, HasRoleCapability
from apps.orders.models import Order, OrderItem
from apps.reports.serializers import ReportsQuerySerializer, ReportsSerializer


MONEY_FIELD = DecimalField(max_digits=20, decimal_places=2)


def _zero_amount():
    return Value(Decimal("0.00"), output_field=MONEY_FIELD)


def _report_date_range(period, anchor_date, start_date=None, end_date=None):
    if period == ReportsQuerySerializer.PERIOD_CUSTOM:
        return start_date, end_date
    if period == ReportsQuerySerializer.PERIOD_DAILY:
        return anchor_date, anchor_date
    if period == ReportsQuerySerializer.PERIOD_WEEKLY:
        week_start = anchor_date - timedelta(days=anchor_date.weekday())
        return week_start, week_start + timedelta(days=6)

    month_start = anchor_date.replace(day=1)
    month_end = anchor_date.replace(
        day=calendar.monthrange(anchor_date.year, anchor_date.month)[1],
    )
    return month_start, month_end


class ReportsView(APIView):
    permission_classes = (HasRoleCapability,)
    required_capability = Capability.REPORTS_VIEW

    def get(self, request):
        query_serializer = ReportsQuerySerializer(data=request.query_params)
        query_serializer.is_valid(raise_exception=True)
        params = query_serializer.validated_data

        period = params["period"]
        anchor_date = params.get("date", timezone.localdate())
        start_date, end_date = _report_date_range(
            period,
            anchor_date,
            params.get("start_date"),
            params.get("end_date"),
        )

        local_tz = timezone.get_current_timezone()
        start_at = timezone.make_aware(
            datetime.combine(start_date, time.min),
            local_tz,
        )
        end_at = timezone.make_aware(
            datetime.combine(end_date + timedelta(days=1), time.min),
            local_tz,
        )
        orders = Order.objects.filter(
            created_at__gte=start_at,
            created_at__lt=end_at,
        )
        cancelled = Q(status=Order.Status.CANCELLED)
        not_cancelled = ~cancelled

        metrics = orders.aggregate(
            total_orders=Count("pk"),
            total_revenue=Coalesce(
                Sum(
                    "total_amount",
                    filter=not_cancelled,
                    output_field=MONEY_FIELD,
                ),
                _zero_amount(),
                output_field=MONEY_FIELD,
            ),
            cancelled_orders=Count("pk", filter=cancelled),
            delivery_orders=Count(
                "pk",
                filter=Q(order_type=Order.OrderType.DELIVERY),
            ),
            delivery_revenue=Coalesce(
                Sum(
                    "total_amount",
                    filter=not_cancelled
                    & Q(order_type=Order.OrderType.DELIVERY),
                    output_field=MONEY_FIELD,
                ),
                _zero_amount(),
                output_field=MONEY_FIELD,
            ),
            takeaway_orders=Count(
                "pk",
                filter=Q(order_type=Order.OrderType.TAKEAWAY),
            ),
            takeaway_revenue=Coalesce(
                Sum(
                    "total_amount",
                    filter=not_cancelled
                    & Q(order_type=Order.OrderType.TAKEAWAY),
                    output_field=MONEY_FIELD,
                ),
                _zero_amount(),
                output_field=MONEY_FIELD,
            ),
        )

        grouped_sales = {
            row["day"]: row
            for row in orders.annotate(
                day=TruncDate("created_at", tzinfo=local_tz),
            ).values("day").annotate(
                order_count=Count("pk"),
                revenue=Coalesce(
                    Sum(
                        "total_amount",
                        filter=not_cancelled,
                        output_field=MONEY_FIELD,
                    ),
                    _zero_amount(),
                    output_field=MONEY_FIELD,
                ),
                cancelled_orders=Count("pk", filter=cancelled),
            )
        }
        daily_sales = []
        for offset in range((end_date - start_date).days + 1):
            report_date = start_date + timedelta(days=offset)
            row = grouped_sales.get(report_date, {})
            daily_sales.append(
                {
                    "date": report_date,
                    "order_count": row.get("order_count", 0),
                    "revenue": row.get("revenue", Decimal("0.00")),
                    "cancelled_orders": row.get("cancelled_orders", 0),
                }
            )

        # Products still linked to a catalogue record: group by product_id only
        # so a name correction on the Product does not create duplicate rows.
        # Max("product_name") picks the lexicographically latest snapshot name
        # as a simple, deterministic tiebreaker when names differ across orders.
        _active_rows = list(
            OrderItem.objects.filter(
                order__created_at__gte=start_at,
                order__created_at__lt=end_at,
                product_id__isnull=False,
            )
            .exclude(order__status=Order.Status.CANCELLED)
            .values("product_id")
            .annotate(
                product_name=Max("product_name"),
                quantity_sold=Sum("quantity"),
            )
            .values("product_id", "product_name", "quantity_sold")
        )

        # Deleted products (FK set to NULL by SET_NULL on delete): group by the
        # snapshot name because product_id is gone and that is the only identity.
        _deleted_rows = list(
            OrderItem.objects.filter(
                order__created_at__gte=start_at,
                order__created_at__lt=end_at,
                product_id__isnull=True,
            )
            .exclude(order__status=Order.Status.CANCELLED)
            .values("product_name")
            .annotate(quantity_sold=Sum("quantity"))
        )

        best_selling_products = sorted(
            [
                {
                    "product_id": row["product_id"],
                    "product_name": row["product_name"],
                    "quantity_sold": row["quantity_sold"],
                }
                for row in _active_rows
            ]
            + [
                {
                    "product_id": None,
                    "product_name": row["product_name"],
                    "quantity_sold": row["quantity_sold"],
                }
                for row in _deleted_rows
            ],
            key=lambda r: (-r["quantity_sold"], r["product_name"]),
        )[:10]

        data = {
            "period": period,
            "start_date": start_date,
            "end_date": end_date,
            **metrics,
            "best_selling_products": best_selling_products,
            "daily_sales": daily_sales,
        }
        return Response(ReportsSerializer(data).data)
