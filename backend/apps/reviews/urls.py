from django.urls import include, path
from rest_framework.routers import DefaultRouter

from apps.reviews.views import (
    AdminReviewViewSet,
    OrderReviewStatusView,
    PublicReviewListView,
    ReviewCreateView,
)


app_name = "reviews"

router = DefaultRouter()
router.register("admin", AdminReviewViewSet, basename="review-admin")

urlpatterns = [
    path("", PublicReviewListView.as_view(), name="review-list"),
    path("", include(router.urls)),
    path("order-status/", OrderReviewStatusView.as_view(), name="review-order-status"),
    path("submit/", ReviewCreateView.as_view(), name="review-submit"),
]
