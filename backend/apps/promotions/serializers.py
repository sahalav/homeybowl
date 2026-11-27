import re
from decimal import Decimal

from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers

from apps.catalog.models import Product
from apps.promotions.models import Offer


COUPON_CODE_RE = re.compile(r"\A[A-Z0-9_-]+\Z")


class OfferSerializer(serializers.ModelSerializer):
    code = serializers.CharField(max_length=32)

    class Meta:
        model = Offer
        fields = (
            "id",
            "code",
            "name",
            "discount_type",
            "discount_value",
            "minimum_order_amount",
            "start_at",
            "expires_at",
            "usage_limit",
            "used_count",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "used_count", "created_at", "updated_at")

    def validate_code(self, value):
        code = value.strip().upper()
        if not COUPON_CODE_RE.fullmatch(code):
            raise serializers.ValidationError(
                "Coupon code may only contain letters, numbers, hyphens, and underscores."
            )
        queryset = Offer.objects.filter(code=code)
        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError("This coupon code is already in use.")
        return code

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter an offer name.")
        return value

    def validate_discount_value(self, value):
        if value is None or value < 0:
            raise serializers.ValidationError("Discount value cannot be negative.")
        return value

    def validate_minimum_order_amount(self, value):
        if value is None or value < 0:
            raise serializers.ValidationError(
                "Minimum order amount cannot be negative."
            )
        return value

    def validate(self, attrs):
        discount_type = attrs.get(
            "discount_type",
            getattr(self.instance, "discount_type", None),
        )
        discount_value = attrs.get(
            "discount_value",
            getattr(self.instance, "discount_value", None),
        )
        start_at = attrs.get(
            "start_at",
            getattr(self.instance, "start_at", None),
        )
        expires_at = attrs.get(
            "expires_at",
            getattr(self.instance, "expires_at", None),
        )
        usage_limit = attrs.get(
            "usage_limit",
            getattr(self.instance, "usage_limit", None),
        )
        used_count = getattr(self.instance, "used_count", 0)

        if (
            discount_type == Offer.DiscountType.PERCENTAGE
            and discount_value is not None
            and discount_value > Decimal("100.00")
        ):
            raise serializers.ValidationError(
                {"discount_value": "Percentage discount cannot exceed 100%."}
            )
        if start_at and expires_at and expires_at < start_at:
            raise serializers.ValidationError(
                {"expires_at": "Expiry date cannot be before the start date."}
            )
        if usage_limit is not None and usage_limit < 1:
            raise serializers.ValidationError(
                {"usage_limit": "Usage limit must be at least 1."}
            )
        if usage_limit is not None and used_count > usage_limit:
            raise serializers.ValidationError(
                {"usage_limit": "Usage limit cannot be below the used count."}
            )
        return attrs


class OfferItemInputSerializer(serializers.Serializer):
    product = serializers.SlugField()
    quantity = serializers.IntegerField(min_value=1, max_value=99)


class OfferValidateSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=32)
    items = OfferItemInputSerializer(many=True, allow_empty=False)

    def validate_code(self, value):
        return value.strip().upper()

    def validate(self, attrs):
        product_slugs = [item["product"] for item in attrs["items"]]
        if len(product_slugs) != len(set(product_slugs)):
            raise serializers.ValidationError(
                {"items": "Each product may only appear once."}
            )

        products = Product.objects.select_related("category").filter(
            slug__in=product_slugs,
            is_active=True,
            is_available=True,
            category__is_active=True,
        )
        products_by_slug = {product.slug: product for product in products}
        if len(products_by_slug) != len(product_slugs):
            raise serializers.ValidationError(
                {"items": "One or more products are unavailable."}
            )

        subtotal = sum(
            (
                products_by_slug[item["product"]].price * item["quantity"]
                for item in attrs["items"]
            ),
            Decimal("0.00"),
        )
        try:
            offer = Offer.objects.get(code=attrs["code"])
        except Offer.DoesNotExist as exc:
            raise serializers.ValidationError(
                {"code": "This coupon code is invalid."}
            ) from exc
        try:
            discount = offer.calculate_for_subtotal(subtotal)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"code": exc.messages}) from exc
        except serializers.ValidationError:
            raise

        attrs["_subtotal"] = subtotal
        attrs["_discount"] = discount
        attrs["_offer"] = offer
        return attrs
