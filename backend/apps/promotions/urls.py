from rest_framework.routers import DefaultRouter

from apps.promotions.views import OfferViewSet


app_name = "offers"

router = DefaultRouter()
router.register("", OfferViewSet, basename="offer")

urlpatterns = router.urls
