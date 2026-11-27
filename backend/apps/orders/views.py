from decimal import Decimal

from django.db.models import (
    Count,
    DecimalField,
    Max,
    Min,
    OuterRef,
    Q,
    Subquery,
    Sum,
    Value,
)
from django.db.models.functions import Coalesce
from rest_framework import filters, mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from apps.accounts.permissions import Capability, HasRoleCapability
from apps.orders.customer_queries import customer_phone_key
from apps.orders.models import Order
from apps.orders.serializers import (
    OrderCreateSerializer,
    OrderCreatedSerializer,
    OrderPaymentStatusUpdateSerializer,
    OrderSerializer,
    OrderStatusUpdateSerializer,
    OrderTrackingRequestSerializer,
    OrderTrackingSerializer,
    CustomerSerializer,
)


class OrderPagination(PageNumberPagination):
    page_size = 25
    page_size_query_param = "page_size"
    max_page_size = 100


class OrderViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Order.objects.prefetch_related("items", "items__product").all()
    serializer_class = OrderSerializer
    pagination_class = OrderPagination
    filter_backends = (filters.SearchFilter, filters.OrderingFilter)
    search_fields = ("order_number", "customer_name", "customer_phone")
    ordering_fields = ("created_at", "total_amount", "status")
    ordering = ("-created_at", "-id")

    def get_permissions(self):
        if self.action in {"create", "track"}:
            return [AllowAny()]
        return [HasRoleCapability()]

    @property
    def required_capability(self):
        if self.action == "update_status":
            return Capability.ORDERS_STATUS_UPDATE
        if self.action == "update_payment_status":
            return Capability.ORDERS_MANAGE
        return Capability.ORDERS_VIEW

    def get_serializer_class(self):
        if self.action == "create":
            return OrderCreateSerializer
        if self.action == "track":
            return OrderTrackingRequestSerializer
        if self.action == "update_status":
            return OrderStatusUpdateSerializer
        if self.action == "update_payment_status":
            return OrderPaymentStatusUpdateSerializer
        return OrderSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        status_filter = self.request.query_params.get("status")
        if status_filter:
            if status_filter not in Order.Status.values:
                raise ValidationError(
                    {"status": "Select a valid order status."}
                )
            queryset = queryset.filter(status=status_filter)
        return queryset

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = serializer.save()
        response_serializer = OrderCreatedSerializer(order)
        return Response(
            response_serializer.data,
            status=status.HTTP_201_CREATED,
        )

    @action(detail=False, methods=("post",), url_path="track")
    def track(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            order = Order.objects.prefetch_related("items").get(
                order_number=serializer.validated_data["order_number"]
            )
        except Order.DoesNotExist as exc:
            raise NotFound("Order not found.") from exc
        return Response(OrderTrackingSerializer(order).data)

    @action(detail=True, methods=("patch",), url_path="status")
    def update_status(self, request, *args, **kwargs):
        order = self.get_object()
        serializer = self.get_serializer(order, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(OrderSerializer(order).data)

    @action(detail=True, methods=("patch",), url_path="payment-status")
    def update_payment_status(self, request, *args, **kwargs):
        order = self.get_object()
        serializer = self.get_serializer(order, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(OrderSerializer(order).data)


class CustomerViewSet(viewsets.ViewSet):
    permission_classes = (HasRoleCapability,)
    required_capability = Capability.CUSTOMERS_VIEW
    pagination_class = OrderPagination

    def _customer_groups(self, phone_keys=None):
        phone_key = customer_phone_key()
        latest_orders = Order.objects.annotate(
            phone_key=customer_phone_key()
        ).filter(
            phone_key=OuterRef("phone_key")
        ).order_by("-created_at", "-pk")
        queryset = Order.objects.annotate(phone_key=phone_key).order_by()
        if phone_keys is not None:
            queryset = queryset.filter(phone_key__in=phone_keys)
        return queryset.values("phone_key").annotate(
            id=Min("pk"),
            name=Subquery(latest_orders.values("customer_name")[:1]),
            phone=Subquery(latest_orders.values("customer_phone")[:1]),
            email=Coalesce(
                Subquery(
                    latest_orders.exclude(customer_email="")
                    .values("customer_email")[:1]
                ),
                Value(""),
            ),
            order_count=Count("pk"),
            total_spending=Coalesce(
                Sum(
                    "total_amount",
                    filter=~Q(status=Order.Status.CANCELLED),
                    output_field=DecimalField(max_digits=12, decimal_places=2),
                ),
                Value(Decimal("0.00")),
                output_field=DecimalField(max_digits=12, decimal_places=2),
            ),
            last_order_at=Max("created_at"),
        ).order_by("-last_order_at", "id")

    def list(self, request):
        search = request.query_params.get("search", "").strip()
        phone_keys = None
        if search:
            matches = Q(customer_name__icontains=search) | Q(
                customer_phone__icontains=search
            )
            digits = "".join(character for character in search if character.isdigit())
            if digits:
                matches |= Q(phone_key__icontains=digits)
            phone_keys = Order.objects.annotate(
                phone_key=customer_phone_key()
            ).filter(matches).values("phone_key").distinct()

        paginator = self.pagination_class()
        page = paginator.paginate_queryset(
            self._customer_groups(phone_keys),
            request,
            view=self,
        )
        return paginator.get_paginated_response(
            CustomerSerializer(page, many=True).data
        )

    def retrieve(self, request, pk=None):
        order = Order.objects.annotate(
            phone_key=customer_phone_key()
        ).filter(pk=pk).values("phone_key").first()
        if order is None:
            raise NotFound("Customer not found.")

        customer = self._customer_groups(
            [order["phone_key"]]
        ).first()
        if customer is None:
            raise NotFound("Customer not found.")
        customer["orders"] = Order.objects.annotate(
            phone_key=customer_phone_key()
        ).filter(
            phone_key=order["phone_key"]
        ).prefetch_related("items")
        return Response(CustomerSerializer(customer).data)
