from decimal import Decimal
from pathlib import Path
from uuid import uuid4

from django.core.validators import MinValueValidator, RegexValidator
from django.db import models


def _logo_path(instance, filename):
    extension = Path(filename).suffix.lower()
    return f"website/logos/{uuid4().hex}{extension}"


class WebsiteSettings(models.Model):
    id = models.PositiveSmallIntegerField(
        primary_key=True,
        default=1,
        editable=False,
    )
    business_name = models.CharField(max_length=160, default="Homey Bowl")
    tagline = models.CharField(
        max_length=255,
        default="Authentic Malabar Flavours, Made with Love",
    )
    address = models.TextField(
        default="Bengaluru, Karnataka – 560048, India.",
    )
    phone = models.CharField(max_length=32, default="+91 7510165163")
    whatsapp_number = models.CharField(
        max_length=15,
        default="917510165163",
        validators=[
            RegexValidator(
                regex=r"\A[0-9]{8,15}\Z",
                message="Enter 8 to 15 digits for the WhatsApp number.",
            ),
        ],
    )
    email = models.EmailField(blank=True, default="orders@homeybowl.com")
    opening_hours = models.TextField(
        default="Monday – Sunday: 11:00 AM – 11:00 PM",
    )
    delivery_timings = models.TextField(blank=True, default="")
    estimated_delivery_time = models.CharField(
        max_length=100,
        blank=True,
        default="",
    )
    minimum_order_amount = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.00"))],
        blank=True,
        null=True,
        default=None,
    )
    delivery_policy = models.TextField(blank=True, default="")
    cancellation_policy = models.TextField(blank=True, default="")
    logo = models.ImageField(
        upload_to=_logo_path,
        blank=True,
        null=True,
    )
    instagram_url = models.URLField(blank=True, default="")
    facebook_url = models.URLField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "website settings"
        verbose_name_plural = "website settings"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def __str__(self):
        return self.business_name


class CallRequest(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "Pending"
        CONTACTED = "contacted", "Contacted"
        COMPLETED = "completed", "Completed"

    name = models.CharField(max_length=160)
    phone_number = models.CharField(max_length=32)
    message = models.TextField()
    status = models.CharField(
        max_length=16,
        choices=Status.choices,
        default=Status.PENDING,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at", "-id")

    def __str__(self):
        return f"{self.name} ({self.phone_number}) - {self.get_status_display()}"
