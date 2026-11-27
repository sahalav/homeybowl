from rest_framework import serializers


class ReportsQuerySerializer(serializers.Serializer):
    PERIOD_DAILY = "daily"
    PERIOD_WEEKLY = "weekly"
    PERIOD_MONTHLY = "monthly"
    PERIOD_CUSTOM = "custom"
    PERIOD_CHOICES = (
        (PERIOD_DAILY, "Daily"),
        (PERIOD_WEEKLY, "Weekly"),
        (PERIOD_MONTHLY, "Monthly"),
        (PERIOD_CUSTOM, "Custom date range"),
    )

    period = serializers.ChoiceField(
        choices=PERIOD_CHOICES,
        default=PERIOD_DAILY,
        required=False,
    )
    date = serializers.DateField(required=False)
    start_date = serializers.DateField(required=False)
    end_date = serializers.DateField(required=False)

    def validate(self, attrs):
        period = attrs["period"]
        start_date = attrs.get("start_date")
        end_date = attrs.get("end_date")

        if period == self.PERIOD_CUSTOM:
            if start_date is None or end_date is None:
                raise serializers.ValidationError(
                    "Custom reports require both start_date and end_date."
                )
            if "date" in attrs:
                raise serializers.ValidationError(
                    "Do not provide date with a custom date range."
                )
            if start_date > end_date:
                raise serializers.ValidationError(
                    {"end_date": "End date must be on or after start date."}
                )
        elif start_date is not None or end_date is not None:
            raise serializers.ValidationError(
                "start_date and end_date are only valid for custom reports."
            )

        return attrs


class BestSellingProductSerializer(serializers.Serializer):
    product_id = serializers.IntegerField(allow_null=True)
    product_name = serializers.CharField()
    quantity_sold = serializers.IntegerField()


class DailySalesSerializer(serializers.Serializer):
    date = serializers.DateField()
    order_count = serializers.IntegerField()
    revenue = serializers.DecimalField(max_digits=20, decimal_places=2)
    cancelled_orders = serializers.IntegerField()


class ReportsSerializer(serializers.Serializer):
    period = serializers.ChoiceField(
        choices=ReportsQuerySerializer.PERIOD_CHOICES,
    )
    start_date = serializers.DateField()
    end_date = serializers.DateField()
    total_orders = serializers.IntegerField()
    total_revenue = serializers.DecimalField(max_digits=20, decimal_places=2)
    cancelled_orders = serializers.IntegerField()
    delivery_orders = serializers.IntegerField()
    delivery_revenue = serializers.DecimalField(max_digits=20, decimal_places=2)
    takeaway_orders = serializers.IntegerField()
    takeaway_revenue = serializers.DecimalField(max_digits=20, decimal_places=2)
    best_selling_products = BestSellingProductSerializer(many=True)
    daily_sales = DailySalesSerializer(many=True)
