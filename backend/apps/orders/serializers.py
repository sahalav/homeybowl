from decimal import Decimal

from django.core import signing
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers

from apps.catalog.models import Product
from apps.orders.models import DeliveryArea, Order, OrderItem
from apps.orders.tracking import (
    create_tracking_token,
    get_order_number_from_tracking_token,
)


class OrderItemInputSerializer(serializers.Serializer):
    product = serializers.SlugField()
    quantity = serializers.IntegerField(min_value=1, max_value=99)


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ("product", "product_name", "quantity", "unit_price", "subtotal")
        read_only_fields = fields


class OrderTrackingItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ("product_name", "quantity", "unit_price", "subtotal")
        read_only_fields = fields


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)
    delivery_area = serializers.StringRelatedField(read_only=True)
    status_display = serializers.CharField(
        source="get_status_display",
        read_only=True,
    )
    payment_method_display = serializers.CharField(
        source="get_payment_method_display",
        read_only=True,
    )
    payment_status_display = serializers.CharField(
        source="get_payment_status_display",
        read_only=True,
    )

    class Meta:
        model = Order
        fields = (
            "id",
            "order_number",
            "customer_name",
            "customer_phone",
            "customer_email",
            "delivery_address",
            "delivery_area",
            "offer_code",
            "discount_amount",
            "order_type",
            "items",
            "subtotal",
            "delivery_fee",
            "total_amount",
            "payment_method",
            "payment_method_display",
            "payment_status",
            "payment_status_display",
            "status",
            "status_display",
            "created_at",
            "updated_at",
        )
        read_only_fields = fields


class OrderCreatedSerializer(serializers.ModelSerializer):
    tracking_token = serializers.SerializerMethodField()
    items = OrderItemSerializer(many=True, read_only=True)
    delivery_area = serializers.StringRelatedField(read_only=True)
    status_display = serializers.CharField(
        source="get_status_display",
        read_only=True,
    )

    class Meta:
        model = Order
        fields = (
            "order_number",
            "status",
            "status_display",
            "payment_method",
            "delivery_area",
            "offer_code",
            "discount_amount",
            "tracking_token",
            "items",
            "subtotal",
            "delivery_fee",
            "total_amount",
            "created_at",
        )
        read_only_fields = fields

    def get_tracking_token(self, obj):
        return create_tracking_token(obj.order_number)


class DeliveryAreaSerializer(serializers.ModelSerializer):
    class Meta:
        model = DeliveryArea
        fields = (
            "id",
            "name",
            "pincode",
            "delivery_charge",
            "is_active",
        )
        read_only_fields = ("id",)

    def validate_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter an area name.")
        return value


class OrderCreateSerializer(serializers.ModelSerializer):
    items = OrderItemInputSerializer(many=True, allow_empty=False)
    delivery_area = serializers.PrimaryKeyRelatedField(
        queryset=DeliveryArea.objects.filter(is_active=True),
        required=False,
        allow_null=True,
    )
    coupon_code = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=32,
    )

    class Meta:
        model = Order
        fields = (
            "customer_name",
            "customer_phone",
            "customer_email",
            "delivery_address",
            "delivery_area",
            "coupon_code",
            "order_type",
            "items",
        )

    def validate_customer_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Enter the customer's name.")
        return value

    def validate_customer_phone(self, value):
        value = value.strip()
        digits = "".join(character for character in value if character.isdigit())
        if (
            not value
            or any(character not in "+()- 0123456789" for character in value)
            or not 10 <= len(digits) <= 15
        ):
            raise serializers.ValidationError(
                "Enter a valid phone number containing 10 to 15 digits."
            )
        return value

    def validate_customer_email(self, value):
        return value.strip()

    def validate_delivery_address(self, value):
        return value.strip()

    def validate(self, attrs):
        delivery_area = attrs.get("delivery_area")
        if (
            attrs["order_type"] == Order.OrderType.DELIVERY
            and not attrs.get("delivery_address")
        ):
            raise serializers.ValidationError(
                {"delivery_address": "A delivery address is required."}
            )
        if (
            attrs["order_type"] == Order.OrderType.DELIVERY
            and delivery_area is None
        ):
            raise serializers.ValidationError(
                {"delivery_area": "Select an active delivery area."}
            )
        if (
            attrs["order_type"] == Order.OrderType.TAKEAWAY
            and delivery_area is not None
        ):
            raise serializers.ValidationError(
                {"delivery_area": "Takeaway orders cannot have a delivery area."}
            )

        product_slugs = [item["product"] for item in attrs["items"]]
        if len(product_slugs) != len(set(product_slugs)):
            raise serializers.ValidationError(
                {"items": "Each product may only appear once in the order."}
            )
        return attrs

    def create(self, validated_data):
        item_inputs = validated_data.pop("items")
        delivery_area = validated_data.pop("delivery_area", None)
        coupon_code = validated_data.pop("coupon_code", "").strip().upper()
        product_slugs = [item["product"] for item in item_inputs]

        with transaction.atomic():
            if delivery_area is not None:
                try:
                    delivery_area = DeliveryArea.objects.select_for_update().get(
                        pk=delivery_area.pk,
                        is_active=True,
                    )
                except DeliveryArea.DoesNotExist as exc:
                    raise serializers.ValidationError(
                        {"delivery_area": "This delivery area is no longer active."}
                    ) from exc

            products = Product.objects.select_for_update().select_related(
                "category"
            ).filter(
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

            order_items = []
            subtotal = Decimal("0.00")
            for item in item_inputs:
                product = products_by_slug[item["product"]]
                item_subtotal = product.price * item["quantity"]
                subtotal += item_subtotal
                order_items.append(
                    OrderItem(
                        product=product,
                        product_name=product.name,
                        quantity=item["quantity"],
                        unit_price=product.price,
                        subtotal=item_subtotal,
                    )
                )

            delivery_fee = (
                delivery_area.delivery_charge
                if delivery_area is not None
                else Decimal("0.00")
            )
            offer = None
            offer_code = ""
            discount_amount = Decimal("0.00")
            if coupon_code:
                from apps.promotions.models import Offer

                try:
                    offer = Offer.objects.select_for_update().get(code=coupon_code)
                except Offer.DoesNotExist as exc:
                    raise serializers.ValidationError(
                        {"coupon_code": "This coupon code is invalid."}
                    ) from exc
                try:
                    discount_amount = offer.calculate_for_subtotal(subtotal)
                except DjangoValidationError as exc:
                    raise serializers.ValidationError(
                        {"coupon_code": exc.messages}
                    ) from exc
                offer_code = offer.code
                offer.used_count += 1
                offer.save(update_fields=("used_count", "updated_at"))

            order = Order.objects.create(
                **validated_data,
                delivery_area=delivery_area,
                offer=offer,
                offer_code=offer_code,
                discount_amount=discount_amount,
                subtotal=subtotal,
                delivery_fee=delivery_fee,
                total_amount=subtotal - discount_amount + delivery_fee,
            )
            for item in order_items:
                item.order = order
            OrderItem.objects.bulk_create(order_items)
        return order


class OrderStatusUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = ("status",)


class OrderPaymentStatusUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Order
        fields = ("payment_status",)


class OrderTrackingRequestSerializer(serializers.Serializer):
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
        return {"order_number": order_number}


class OrderTrackingSerializer(serializers.ModelSerializer):
    items = OrderTrackingItemSerializer(many=True, read_only=True)
    status_display = serializers.CharField(
        source="get_status_display",
        read_only=True,
    )
    payment_status_display = serializers.CharField(
        source="get_payment_status_display",
        read_only=True,
    )

    class Meta:
        model = Order
        fields = (
            "order_number",
            "created_at",
            "items",
            "subtotal",
            "offer_code",
            "discount_amount",
            "delivery_fee",
            "total_amount",
            "payment_status",
            "payment_status_display",
            "status",
            "status_display",
        )
        read_only_fields = fields


class CustomerSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    phone = serializers.CharField()
    email = serializers.EmailField(allow_blank=True)
    order_count = serializers.IntegerField()
    total_spending = serializers.DecimalField(max_digits=12, decimal_places=2)
    last_order_at = serializers.DateTimeField()
    orders = OrderSerializer(many=True, read_only=True, required=False)
