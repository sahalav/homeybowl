from decimal import Decimal
from uuid import uuid4

from django.core.validators import MinValueValidator, RegexValidator
from django.db import models

from apps.catalog.models import Product


def generate_order_number():
    return f"HB-{uuid4().hex[:12].upper()}"


class DeliveryArea(models.Model):
    name = models.CharField(max_length=160)
    pincode = models.CharField(
        max_length=6,
        validators=[
            RegexValidator(
                regex=r"\A[0-9]{6}\Z",
                message="Enter a valid six-digit PIN code.",
            ),
        ],
    )
    delivery_charge = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        ordering = ("name", "pincode", "pk")

    def __str__(self):
        return f"{self.name} ({self.pincode})"


class Order(models.Model):
    class OrderType(models.TextChoices):
        DELIVERY = "delivery", "Delivery"
        TAKEAWAY = "takeaway", "Takeaway / Pickup"

    class Status(models.TextChoices):
        NEW = "new", "New"
        CONFIRMED = "confirmed", "Confirmed"
        PREPARING = "preparing", "Preparing"
        OUT_FOR_DELIVERY = "out_for_delivery", "Out for Delivery"
        DELIVERED = "delivered", "Delivered"
        CANCELLED = "cancelled", "Cancelled"

    class PaymentMethod(models.TextChoices):
        CASH_ON_DELIVERY = "cash_on_delivery", "Cash on Delivery"

    class PaymentStatus(models.TextChoices):
        PENDING = "pending", "Pending"
        PAID = "paid", "Paid"

    order_number = models.CharField(
        max_length=15,
        unique=True,
        default=generate_order_number,
        editable=False,
    )
    customer_name = models.CharField(max_length=160)
    customer_phone = models.CharField(max_length=32)
    customer_email = models.EmailField(blank=True, default="")
    delivery_address = models.TextField(blank=True)
    delivery_area = models.ForeignKey(
        DeliveryArea,
        related_name="orders",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
    )
    offer = models.ForeignKey(
        "promotions.Offer",
        related_name="orders",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
    )
    offer_code = models.CharField(max_length=32, blank=True, default="")
    discount_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    order_type = models.CharField(
        max_length=12,
        choices=OrderType.choices,
        default=OrderType.DELIVERY,
    )
    subtotal = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    delivery_fee = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    total_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
    )
    payment_method = models.CharField(
        max_length=24,
        choices=PaymentMethod.choices,
        default=PaymentMethod.CASH_ON_DELIVERY,
    )
    payment_status = models.CharField(
        max_length=12,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
    )
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.NEW,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at", "-id")

    def __str__(self):
        return f"{self.order_number} - {self.customer_name}"


class Customer(Order):
    class Meta:
        proxy = True
        verbose_name = "Customer"
        verbose_name_plural = "Customers"


class OrderItem(models.Model):
    order = models.ForeignKey(
        Order,
        related_name="items",
        on_delete=models.CASCADE,
    )
    product = models.ForeignKey(
        Product,
        related_name="order_items",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
    )
    product_name = models.CharField(max_length=160)
    quantity = models.PositiveIntegerField(
        validators=[MinValueValidator(1)],
    )
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    subtotal = models.DecimalField(max_digits=10, decimal_places=2)

    class Meta:
        ordering = ("id",)
        constraints = [
            models.CheckConstraint(
                condition=models.Q(quantity__gte=1),
                name="orders_item_quantity_gte_1",
            ),
        ]

    def __str__(self):
        return f"{self.product_name} x {self.quantity}"
