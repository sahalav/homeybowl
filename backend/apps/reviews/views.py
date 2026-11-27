from django.db import transaction
from rest_framework import mixins, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.generics import ListAPIView
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.permissions import Capability, HasRoleCapability
from apps.orders.models import Order
from apps.reviews.models import Review
from apps.reviews.serializers import (
    AdminReviewSerializer,
    OrderReviewAccessSerializer,
    PublicReviewSerializer,
    ReviewCreateSerializer,
)


class ReviewPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = "page_size"
    max_page_size = 100


class PublicReviewListView(ListAPIView):
    permission_classes = (AllowAny,)
    serializer_class = PublicReviewSerializer
    pagination_class = ReviewPagination

    def get_queryset(self):
        return Review.objects.filter(
            status=Review.Status.APPROVED,
        ).select_related("order")


class OrderReviewStatusView(APIView):
    permission_classes = (AllowAny,)

    def post(self, request):
        serializer = OrderReviewAccessSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order = Order.objects.filter(
            order_number=serializer.validated_data["order_number"],
        ).first()
        if order is None:
            raise NotFound("Order not found.")

        review = Review.objects.filter(order=order).first()
        can_review = order.status == Order.Status.DELIVERED and review is None
        return Response(
            {
                "can_review": can_review,
                "review_status": review.status if review else None,
            }
        )


class ReviewCreateView(APIView):
    permission_classes = (AllowAny,)

    def post(self, request):
        serializer = ReviewCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        order_number = serializer.validated_data["order_number"]

        with transaction.atomic():
            try:
                order = Order.objects.select_for_update().get(
                    order_number=order_number,
                )
            except Order.DoesNotExist as exc:
                raise NotFound("Order not found.") from exc

            if order.status != Order.Status.DELIVERED:
                raise ValidationError(
                    {"detail": "A review can be submitted after delivery."}
                )
            if Review.objects.filter(order=order).exists():
                return Response(
                    {"detail": "This order already has a review."},
                    status=status.HTTP_409_CONFLICT,
                )

            review = Review.objects.create(
                order=order,
                rating=serializer.validated_data["rating"],
                comment=serializer.validated_data["comment"],
            )

        return Response(
            {
                "id": review.pk,
                "status": review.status,
                "created_at": review.created_at,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminReviewViewSet(
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.DestroyModelMixin,
    viewsets.GenericViewSet,
):
    queryset = Review.objects.select_related("order").all()
    serializer_class = AdminReviewSerializer
    pagination_class = ReviewPagination
    permission_classes = (HasRoleCapability,)

    @property
    def required_capability(self):
        if self.action in {"approve", "hide", "destroy"}:
            return Capability.REVIEWS_MANAGE
        return Capability.REVIEWS_VIEW

    @action(detail=True, methods=("post",))
    def approve(self, request, pk=None):
        review = self.get_object()
        review.status = Review.Status.APPROVED
        review.save(update_fields=("status", "updated_at"))
        return Response(self.get_serializer(review).data)

    @action(detail=True, methods=("post",))
    def hide(self, request, pk=None):
        review = self.get_object()
        review.status = Review.Status.HIDDEN
        review.save(update_fields=("status", "updated_at"))
        return Response(self.get_serializer(review).data)
