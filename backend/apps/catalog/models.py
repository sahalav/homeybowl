from decimal import Decimal
from pathlib import Path
from uuid import uuid4

from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import models, transaction
from django.utils.text import slugify


def product_image_path(instance, filename):
    extension = Path(filename).suffix.lower()
    return f"catalog/products/{uuid4().hex}{extension}"


def _unique_slug(instance, value):
    base_slug = slugify(value) or "item"
    slug = base_slug
    suffix = 2
    manager = type(instance)._default_manager
    while manager.filter(slug=slug).exclude(pk=instance.pk).exists():
        slug = f"{base_slug}-{suffix}"
        suffix += 1
    return slug


class Category(models.Model):
    name = models.CharField(max_length=100)
    slug = models.SlugField(max_length=120, unique=True, blank=True)
    description = models.TextField(blank=True)
    is_active = models.BooleanField(default=True)
    display_order = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("display_order", "name", "id")
        verbose_name_plural = "categories"

    def save(self, *args, **kwargs):
        if not self.slug:
            self.slug = _unique_slug(self, self.name)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.name


class Product(models.Model):
    name = models.CharField(max_length=160)
    slug = models.SlugField(max_length=180, unique=True, blank=True)
    category = models.ForeignKey(
        Category,
        related_name="products",
        on_delete=models.PROTECT,
    )
    description = models.TextField(blank=True)
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        validators=[MinValueValidator(Decimal("0.01"))],
    )
    image = models.ImageField(
        upload_to=product_image_path,
        blank=True,
        null=True,
    )
    image_url = models.URLField(blank=True, max_length=2048)
    image_credit = models.CharField(max_length=500, blank=True)
    is_veg = models.BooleanField(default=False)
    is_popular = models.BooleanField(default=False)
    rating = models.DecimalField(
        max_digits=3,
        decimal_places=2,
        blank=True,
        null=True,
        validators=[
            MinValueValidator(Decimal("0")),
            MaxValueValidator(Decimal("5")),
        ],
    )
    is_available = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("category__display_order", "name", "id")

    def save(self, *args, **kwargs):
        previous_image = None
        if self.pk:
            previous_image = (
                type(self)._default_manager.filter(pk=self.pk)
                .values_list("image", flat=True)
                .first()
            )
        if not self.slug:
            self.slug = _unique_slug(self, self.name)
        super().save(*args, **kwargs)

        current_image = self.image.name if self.image else None
        if previous_image and previous_image != current_image:
            storage = self._meta.get_field("image").storage
            transaction.on_commit(lambda: storage.delete(previous_image))

    def delete(self, *args, **kwargs):
        image_name = self.image.name if self.image else None
        storage = self._meta.get_field("image").storage
        result = super().delete(*args, **kwargs)
        if image_name:
            transaction.on_commit(lambda: storage.delete(image_name))
        return result

    def __str__(self):
        return self.name
