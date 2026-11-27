from decimal import Decimal, ROUND_HALF_UP

from django.core.exceptions import ValidationError
from django.core.validators import MinValueValidator
from django.db import models
from django.utils import timezone


class Offer(models.Model):
    class DiscountType(models.TextChoices):
        PERCENTAGE = "percentage", "Percentage"
        FIXED = "fixed", "Fixed amount"

    code = models.CharField(max_length=32, unique=True)
    name = models.CharField(max_length=160)
    discount_type = models.CharField(
        max_length=12,
        choices=DiscountType.choices,
    )
    discount_value = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    minimum_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        default=Decimal("0.00"),
        validators=[MinValueValidator(Decimal("0.00"))],
    )
    start_at = models.DateTimeField()
    expires_at = models.DateTimeField()
    usage_limit = models.PositiveIntegerField(
        null=True,
        blank=True,
    )
    used_count = models.PositiveIntegerField(default=0)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at", "-pk")
        constraints = [
            models.CheckConstraint(
                condition=models.Q(discount_value__gte=0),
                name="promotions_discount_value_gte_0",
            ),
            models.CheckConstraint(
                condition=models.Q(minimum_order_amount__gte=0),
                name="promotions_minimum_amount_gte_0",
            ),
            models.CheckConstraint(
                condition=models.Q(expires_at__gte=models.F("start_at")),
                name="promotions_expiry_gte_start",
            ),
            models.CheckConstraint(
                condition=models.Q(used_count__gte=0),
                name="promotions_used_count_gte_0",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(discount_type="fixed", discount_value__gte=0)
                    | (
                        models.Q(discount_type="percentage")
                        & models.Q(discount_value__lte=100)
                        & models.Q(discount_value__gte=0)
                    )
                ),
                name="promotions_valid_discount",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(usage_limit__isnull=True)
                    | models.Q(usage_limit__gte=1)
                ),
                name="promotions_usage_limit_gte_1",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(usage_limit__isnull=True)
                    | models.Q(used_count__lte=models.F("usage_limit"))
                ),
                name="promotions_usage_not_exceeded",
            ),
        ]

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        self.name = self.name.strip()
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        self.code = (self.code or "").strip().upper()
        self.name = (self.name or "").strip()

        if not self.code:
            raise ValidationError({"code": "Enter a coupon code."})
        if not self.name:
            raise ValidationError({"name": "Enter an offer name."})
        if self.discount_value is None or self.discount_value < 0:
            raise ValidationError(
                {"discount_value": "Discount value cannot be negative."}
            )
        if self.minimum_order_amount is None or self.minimum_order_amount < 0:
            raise ValidationError(
                {"minimum_order_amount": "Minimum order amount cannot be negative."}
            )
        if self.discount_type == self.DiscountType.PERCENTAGE:
            if self.discount_value > Decimal("100.00"):
                raise ValidationError(
                    {"discount_value": "Percentage discount cannot exceed 100%."}
                )
        if self.start_at and self.expires_at and self.expires_at < self.start_at:
            raise ValidationError(
                {"expires_at": "Expiry date cannot be before the start date."}
            )
        if self.usage_limit is not None and self.usage_limit < 1:
            raise ValidationError(
                {"usage_limit": "Usage limit must be at least 1."}
            )
        if self.usage_limit is not None and self.used_count > self.usage_limit:
            raise ValidationError(
                {"used_count": "Used count cannot exceed the usage limit."}
            )

    def calculate_for_subtotal(self, subtotal):
        subtotal = Decimal(subtotal)
        now = timezone.now()

        if not self.is_active:
            raise ValidationError("This offer is inactive.")
        if now < self.start_at:
            raise ValidationError("This offer has not started.")
        if now >= self.expires_at:
            raise ValidationError("This offer has expired.")
        if subtotal < self.minimum_order_amount:
            raise ValidationError(
                "The order subtotal does not meet the minimum order amount."
            )
        if self.usage_limit is not None and self.used_count >= self.usage_limit:
            raise ValidationError("This offer has reached its usage limit.")

        if self.discount_type == self.DiscountType.PERCENTAGE:
            discount = (
                subtotal * self.discount_value / Decimal("100")
            ).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
        else:
            discount = self.discount_value

        if discount < 0:
            raise ValidationError("Discount value cannot be negative.")
        if discount > subtotal:
            raise ValidationError(
                "Fixed discount cannot exceed the eligible order subtotal."
            )
        return discount

    def __str__(self):
        return f"{self.code} - {self.name}"
