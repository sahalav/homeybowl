import re

from django.db import transaction
from rest_framework import serializers

from apps.core.models import WebsiteSettings


class LimitedImageField(serializers.ImageField):
    max_size = 5 * 1024 * 1024

    def to_internal_value(self, data):
        if data is not None and getattr(data, "size", 0) > self.max_size:
            raise serializers.ValidationError(
                "Logo file size cannot exceed 5 MB."
            )
        return super().to_internal_value(data)


class WebsiteSettingsSerializer(serializers.ModelSerializer):
    logo = LimitedImageField(required=False)
    clear_logo = serializers.BooleanField(write_only=True, required=False)

    class Meta:
        model = WebsiteSettings
        fields = (
            "business_name",
            "tagline",
            "address",
            "phone",
            "whatsapp_number",
            "email",
            "opening_hours",
            "delivery_timings",
            "estimated_delivery_time",
            "minimum_order_amount",
            "delivery_policy",
            "cancellation_policy",
            "logo",
            "clear_logo",
            "instagram_url",
            "facebook_url",
            "updated_at",
        )
        read_only_fields = ("updated_at",)

    def validate_business_name(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Business name is required.")
        return value

    def validate_whatsapp_number(self, value):
        value = value.strip()
        if not re.fullmatch(r"\d{8,15}", value):
            raise serializers.ValidationError(
                "Enter 8 to 15 digits, including the country code."
            )
        return value

    def validate(self, attrs):
        if attrs.get("clear_logo") and "logo" in attrs:
            raise serializers.ValidationError(
                {"logo": "Upload a logo or remove the current logo, not both."}
            )
        return attrs

    def update(self, instance, validated_data):
        clear_logo = validated_data.pop("clear_logo", False)
        old_logo = instance.logo if clear_logo else None
        old_logo_name = old_logo.name if old_logo else None
        old_logo_storage = old_logo.storage if old_logo else None
        if clear_logo:
            validated_data["logo"] = None

        instance = super().update(instance, validated_data)
        if old_logo_name:
            transaction.on_commit(
                lambda: old_logo_storage.delete(old_logo_name)
            )
        return instance

