from decimal import Decimal, InvalidOperation

from django.db import transaction
from django.db.models.deletion import ProtectedError
from rest_framework import filters, status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.response import Response

from apps.accounts.permissions import Capability, user_has_capability
from apps.catalog.models import Category, Product
from apps.catalog.permissions import CatalogPermission
from apps.catalog.serializers import CategorySerializer, ProductSerializer


class CatalogPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100

    def get_page_size(self, request):
        value = request.query_params.get(self.page_size_query_param)
        if value is None:
            return self.page_size
        try:
            page_size = int(value)
        except ValueError:
            raise ValidationError(
                {"page_size": "Enter a positive whole number."}
            ) from None
        if page_size < 1:
            raise ValidationError(
                {"page_size": "Enter a positive whole number."}
            )
        return min(page_size, self.max_page_size)


def _boolean_filter(params, name):
    value = params.get(name)
    if value is None:
        return None
    normalized = value.strip().lower()
    if normalized in {"true", "1", "yes"}:
        return True
    if normalized in {"false", "0", "no"}:
        return False
    raise ValidationError({name: "Expected true or false."})


def _price_filter(params, name):
    value = params.get(name)
    if value is None:
        return None
    try:
        price = Decimal(value)
    except (InvalidOperation, TypeError, ValueError):
        raise ValidationError({name: "Enter a valid decimal amount."}) from None
    if not price.is_finite() or price < 0:
        raise ValidationError({name: "Enter a non-negative finite amount."})
    return price


class CategoryViewSet(viewsets.ModelViewSet):
    lookup_field = "slug"
    serializer_class = CategorySerializer
    permission_classes = (CatalogPermission,)
    pagination_class = CatalogPagination
    filter_backends = (filters.SearchFilter, filters.OrderingFilter)
    search_fields = ("name", "description")
    ordering_fields = ("name", "display_order", "created_at")
    ordering = ("display_order", "name")

    def get_queryset(self):
        queryset = Category.objects.all()
        if not user_has_capability(self.request.user, Capability.CATALOG_VIEW):
            queryset = queryset.filter(is_active=True)
        active = _boolean_filter(self.request.query_params, "is_active")
        if active is not None:
            queryset = queryset.filter(is_active=active)
        return queryset

    def destroy(self, request, *args, **kwargs):
        category = self.get_object()
        try:
            with transaction.atomic():
                category.delete()
        except ProtectedError:
            return Response(
                {"detail": "Category cannot be deleted while products use it."},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProductViewSet(viewsets.ModelViewSet):
    lookup_field = "slug"
    serializer_class = ProductSerializer
    permission_classes = (CatalogPermission,)
    parser_classes = (JSONParser, FormParser, MultiPartParser)
    pagination_class = CatalogPagination
    filter_backends = (filters.SearchFilter, filters.OrderingFilter)
    search_fields = ("name", "description", "category__name")
    ordering_fields = ("name", "price", "rating", "created_at")
    ordering = ("category__display_order", "name")

    def get_queryset(self):
        queryset = Product.objects.select_related("category").all()
        can_view_all = user_has_capability(
            self.request.user,
            Capability.CATALOG_VIEW,
        )
        if not can_view_all:
            queryset = queryset.filter(
                is_active=True,
                is_available=True,
                category__is_active=True,
            )

        params = self.request.query_params
        category = params.get("category")
        if category:
            queryset = queryset.filter(category__slug=category)

        for field in ("is_veg", "is_popular", "is_available", "is_active"):
            value = _boolean_filter(params, field)
            if value is not None:
                queryset = queryset.filter(**{field: value})

        min_price = _price_filter(params, "min_price")
        max_price = _price_filter(params, "max_price")
        if min_price is not None and max_price is not None and min_price > max_price:
            raise ValidationError(
                {"min_price": "Must be less than or equal to max_price."}
            )
        if min_price is not None:
            queryset = queryset.filter(price__gte=min_price)
        if max_price is not None:
            queryset = queryset.filter(price__lte=max_price)
        return queryset

    def perform_destroy(self, instance):
        instance.delete()
