from django.core import signing
from rest_framework import serializers

from apps.orders.tracking import get_order_number_from_tracking_token
from apps.reviews.models import Review


class OrderReviewAccessSerializer(serializers.Serializer):
    tracking_token = serializers.CharField(max_length=256)

    def validate(self, attrs):
        try:
            order_number = get_order_number_from_tracking_token(
                attrs["tracking_token"]
            )
        except signing.BadSignature as exc:
            raise serializers.ValidationError(
                {"tracking_token": "Invalid order tracking token."}
            ) from exc
        return {**attrs, "order_number": order_number}


class ReviewCreateSerializer(OrderReviewAccessSerializer):
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(max_length=2000, trim_whitespace=True)

    def validate_comment(self, comment):
        if not comment:
            raise serializers.ValidationError("Enter a review.")
        return comment


class PublicReviewSerializer(serializers.ModelSerializer):
    verified_customer = serializers.SerializerMethodField()

    class Meta:
        model = Review
        fields = ("id", "rating", "comment", "verified_customer", "created_at")
        read_only_fields = fields

    def get_verified_customer(self, obj):
        return "Verified customer"


class AdminReviewSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.order_number", read_only=True)
    customer_name = serializers.CharField(source="order.customer_name", read_only=True)

    class Meta:
        model = Review
        fields = (
            "id",
            "order_number",
            "customer_name",
            "rating",
            "comment",
            "status",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields
