from rest_framework.routers import DefaultRouter

from apps.orders.delivery import DeliveryAreaViewSet


app_name = "delivery"

router = DefaultRouter()
router.register("areas", DeliveryAreaViewSet, basename="delivery-area")

urlpatterns = router.urls
