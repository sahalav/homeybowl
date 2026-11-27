import warnings
from pathlib import Path

from PIL import Image, UnidentifiedImageError
from rest_framework import serializers

from apps.catalog.models import Category, Product


MAX_IMAGE_SIZE = 5 * 1024 * 1024
ALLOWED_IMAGE_EXTENSIONS = {
    "JPEG": {".jpg", ".jpeg"},
    "PNG": {".png"},
    "WEBP": {".webp"},
}
MAX_IMAGE_PIXELS = 25_000_000


class ValidatedImageField(serializers.ImageField):
    def to_internal_value(self, data):
        size = getattr(data, "size", None)
        if size is None:
            raise serializers.ValidationError("Expected an uploaded image file.")
        if size > MAX_IMAGE_SIZE:
            raise serializers.ValidationError(
                "Image file must be 5 MB or smaller."
            )
        return super().to_internal_value(data)


def _validate_unique_slug(model, slug, instance):
    if not slug:
        return slug
    queryset = model.objects.filter(slug=slug)
    if instance:
        queryset = queryset.exclude(pk=instance.pk)
    if queryset.exists():
        raise serializers.ValidationError("This slug is already in use.")
    return slug


class CategorySerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True, max_length=120)

    class Meta:
        model = Category
        fields = (
            "id",
            "name",
            "slug",
            "description",
            "is_active",
            "display_order",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_slug(self, slug):
        return _validate_unique_slug(Category, slug, self.instance)


class ProductSerializer(serializers.ModelSerializer):
    slug = serializers.SlugField(required=False, allow_blank=True, max_length=180)
    category = serializers.SlugRelatedField(
        slug_field="slug",
        queryset=Category.objects.all(),
    )
    image = ValidatedImageField(required=False, allow_null=True)

    class Meta:
        model = Product
        fields = (
            "id",
            "name",
            "slug",
            "category",
            "description",
            "price",
            "image",
            "image_url",
            "image_credit",
            "is_veg",
            "is_popular",
            "rating",
            "is_available",
            "is_active",
            "created_at",
            "updated_at",
        )
        read_only_fields = ("id", "created_at", "updated_at")

    def validate_slug(self, slug):
        return _validate_unique_slug(Product, slug, self.instance)

    def validate_category(self, category):
        if category.is_active:
            return category
        if self.instance and self.instance.category_id == category.pk:
            return category
        raise serializers.ValidationError(
            "Products can only be assigned to an active category."
        )

    def validate_price(self, price):
        if price <= 0:
            raise serializers.ValidationError("Price must be greater than zero.")
        return price

    def validate_rating(self, rating):
        if rating is not None and not 0 <= rating <= 5:
            raise serializers.ValidationError("Rating must be between 0 and 5.")
        return rating

    def validate_image(self, image):
        try:
            image.seek(0)
            with warnings.catch_warnings():
                warnings.simplefilter("error", Image.DecompressionBombWarning)
                with Image.open(image) as uploaded_image:
                    image_format = uploaded_image.format
                    width, height = uploaded_image.size
                    if width * height > MAX_IMAGE_PIXELS:
                        raise serializers.ValidationError(
                            "Image dimensions exceed the allowed limit."
                        )
                    uploaded_image.verify()
        except serializers.ValidationError:
            raise
        except (
            Image.DecompressionBombError,
            Image.DecompressionBombWarning,
            OSError,
            UnidentifiedImageError,
            ValueError,
        ) as exc:
            raise serializers.ValidationError(
                "Upload a valid JPEG, PNG, or WebP image."
            ) from exc
        finally:
            image.seek(0)

        allowed_extensions = ALLOWED_IMAGE_EXTENSIONS.get(image_format)
        extension = Path(image.name).suffix.lower()
        if not allowed_extensions or extension not in allowed_extensions:
            raise serializers.ValidationError(
                "Image content and file extension must match JPEG, PNG, or WebP."
            )
        return image
